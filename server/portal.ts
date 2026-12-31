import { createHash, createHmac, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto'
import { once } from 'node:events'
import { createReadStream, createWriteStream } from 'node:fs'
import { mkdir, open, rename, rm, stat } from 'node:fs/promises'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { basename, extname, join, resolve, sep } from 'node:path'

import {
  createServerClient,
  parseCookieHeader,
  serializeCookieHeader,
} from '@supabase/ssr'
import type { EmailOtpType, User } from '@supabase/supabase-js'
import { z } from 'zod'

import {
  emailOnlySchema,
  memberSchema,
  profileUpdateSchema,
  registrationSchema,
  resetPasswordSchema,
  signInSchema,
  type PublicConfiguration,
} from '../src/lib/member-schema.ts'
import { adminCommandSchema } from '../src/lib/admin-schema.ts'
import { genealogySnapshotSchema } from '../src/lib/genealogy-schema.ts'
import {
  lmsAdminSnapshotSchema,
  lmsAdminCommandSchema,
  lmsMemberCommandSchema,
  lmsMemberSnapshotSchema,
  type LmsAdminCommand,
} from '../src/lib/lms-schema.ts'
import { adminKycCommandSchema, kycSnapshotSchema } from '../src/lib/kyc-schema.ts'
import { networkSnapshotSchema } from '../src/lib/network-schema.ts'
import {
  adminMindcoinCommandSchema,
  adminMindcoinSnapshotSchema,
  mindcoinCashoutConfirmSchema,
  mindcoinCashoutTicketSchema,
  mindcoinSnapshotSchema,
  mindcoinTicketSchema,
} from '../src/lib/mindcoin-schema.ts'
import {
  portalEntriesSnapshotSchema,
  portalEntryCommandSchema,
} from '../src/lib/portal-entries-schema.ts'
import {
  saveCommandSchema,
  savePermissionsSchema,
  saveWorkspaceSchema,
  sciDiCommandSchema,
  sciDiWorkspaceSchema,
  workspaceCommandSchema,
  workspaceSchema,
  type LearningPortal,
} from '../src/lib/workspace-schema.ts'

type Environment = Record<string, string | undefined>
type Request = IncomingMessage & { body?: unknown }
type AuthConfig = { appUrl: URL; supabaseUrl: URL; anonKey: string }
type ServerConfig = AuthConfig & { signingKey: Buffer }
type OpenConfiguration = Extract<PublicConfiguration, { available: true }>

const databaseConfiguration = z.array(z.object({
  is_open: z.boolean(),
  server_key_valid: z.boolean(),
  terms_url: z.string().nullable(),
  privacy_url: z.string().nullable(),
  terms_version: z.string().nullable(),
  privacy_version: z.string().nullable(),
})).length(1)

const profileSchema = z.object({
  humanet_id: z.string(),
  first_name: z.string(),
  last_name: z.string(),
  birth_date: z.string(),
  country: z.string(),
  city: z.string(),
  phone: z.string(),
  photo_key: z.string().nullable().optional(),
  terms_version: z.string(),
  privacy_version: z.string(),
  suspended_at: z.string().nullable().optional(),
})

const applicationSchema = z.object({
  status: z.enum(['soumise', 'en_cours', 'acceptee', 'refusee']),
  submitted_at: z.string(),
}).nullable()

const consentSchema = z.strictObject({
  acceptedTerms: z.literal(true),
  termsVersion: z.string().min(1).max(80),
  privacyVersion: z.string().min(1).max(80),
})

class RequestError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

function isLocalHost(url: URL) {
  return ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
}

function parseServiceUrl(value: string | undefined, production: boolean) {
  if (!value) return null
  try {
    const url = new URL(value)
    if (
      url.username || url.password || url.search || url.hash || url.pathname !== '/'
      || (url.protocol !== 'https:' && !(url.protocol === 'http:' && isLocalHost(url) && !production))
    ) return null
    return url
  } catch {
    return null
  }
}

function isPublicKey(key: string) {
  if (/^sb_publishable_[a-zA-Z0-9_-]+$/.test(key)) return true
  const parts = key.split('.')
  if (parts.length !== 3) return false
  try {
    const payload: unknown = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'))
    return z.object({ role: z.literal('anon') }).safeParse(payload).success
  } catch {
    return false
  }
}

function readAuthConfig(env: Environment): AuthConfig | null {
  const production = env.NODE_ENV === 'production' || env.VERCEL === '1'
  const appUrl = parseServiceUrl(env.APP_URL, production)
  const supabaseUrl = parseServiceUrl(env.SUPABASE_URL, production)
  const anonKey = env.SUPABASE_ANON_KEY?.trim()
  return appUrl && supabaseUrl && anonKey && isPublicKey(anonKey)
    ? { appUrl, supabaseUrl, anonKey }
    : null
}

function readConfig(env: Environment): ServerConfig | null {
  const auth = readAuthConfig(env)
  const secret = env.PORTAL_SIGNING_SECRET?.trim()
  if (!auth || !secret || !/^[a-f0-9]{64}$/.test(secret)) return null
  return { ...auth, signingKey: Buffer.from(secret, 'hex') }
}

function signProof(config: ServerConfig, operation: string, identity: string, values: object = {}) {
  const proof_payload = JSON.stringify({
    ...values,
    operation,
    identity,
    issuedAt: Math.floor(Date.now() / 1000),
    nonce: randomBytes(16).toString('hex'),
  })
  return {
    proof_payload,
    proof_signature: createHmac('sha256', config.signingKey).update(proof_payload).digest('hex'),
  }
}

type LmsRawAsset = {
  id: string
  storageKey: string
  originalName: string
  mime: string
  kind: 'video' | 'pdf' | 'image'
  sizeBytes: number
  durationSeconds: number | null
  createdAt: string
  [key: string]: unknown
}

function signStoredFileUrl(config: ServerConfig, key: string, mime: string, name: string) {
  const payload = Buffer.from(JSON.stringify({
    k: key, m: mime, n: name,
    e: Math.floor(Date.now() / 1000) + 3600,
  })).toString('base64url')
  const signature = createHmac('sha256', config.signingKey).update(payload).digest('base64url')
  return `/api/portal?action=lms-file&token=${encodeURIComponent(`${payload}.${signature}`)}`
}

const storedMimeByExtension: Record<string, string> = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', pdf: 'application/pdf',
}

function storedKeyUrl(config: ServerConfig, rawKey: unknown, fallbackName: string) {
  if (typeof rawKey !== 'string' || !/^[a-f0-9-]{36}\.[a-z0-9]+$/.test(rawKey)) return null
  const extension = rawKey.slice(rawKey.lastIndexOf('.') + 1)
  const mime = storedMimeByExtension[extension]
  if (!mime) return null
  return signStoredFileUrl(config, rawKey, mime, `${fallbackName}.${extension}`)
}

function mapPhotoKeys(config: ServerConfig, raw: unknown): unknown {
  if (Array.isArray(raw)) return raw.map((item) => mapPhotoKeys(config, item))
  if (!raw || typeof raw !== 'object') return raw
  const source = raw as Record<string, unknown>
  const out: Record<string, unknown> = {}
  let hasPhotoKey = false
  let photoUrl: string | null = null
  for (const [key, value] of Object.entries(source)) {
    if (key === 'photoKey') {
      hasPhotoKey = true
      photoUrl = storedKeyUrl(config, value, 'photo-profil')
      continue
    }
    if (key === 'photoUrl') continue
    out[key] = mapPhotoKeys(config, value)
  }
  if (hasPhotoKey) out.photoUrl = photoUrl
  else if ('photoUrl' in source) out.photoUrl = source.photoUrl
  return out
}

function mapKycSnapshot(config: ServerConfig, raw: unknown): unknown {
  const data = raw && typeof raw === 'object' ? raw as Record<string, unknown> : {}
  const text = (value: unknown) => (typeof value === 'string' && value.trim() ? value : null)
  const documentKey = text(data.documentKey)
  const documentMime = text(data.documentMime)
  const documentName = text(data.documentName)
  const selfieKey = text(data.selfieKey)
  const selfieMime = text(data.selfieMime)
  const selfieName = text(data.selfieName)
  return {
    status: text(data.status) ?? 'non_depose',
    documentType: text(data.documentType),
    documentUrl: documentKey && documentMime
      ? signStoredFileUrl(config, documentKey, documentMime, documentName ?? 'piece-identite')
      : null,
    documentName,
    selfieUrl: selfieKey && selfieMime
      ? signStoredFileUrl(config, selfieKey, selfieMime, selfieName ?? 'photo-faciale')
      : null,
    selfieName,
    profilePhotoUrl: storedKeyUrl(config, data.profilePhotoKey, 'photo-profil'),
    submittedAt: text(data.submittedAt),
    reviewedAt: text(data.reviewedAt),
    reviewNote: text(data.reviewNote),
    updatedAt: text(data.updatedAt),
  }
}

function mapAdminKycSnapshot(config: ServerConfig, raw: unknown): { generatedAt: string; members: { userId: string; photoUrl: string | null }[] } {
  const data = raw && typeof raw === 'object' ? raw as Record<string, unknown> : {}
  const text = (value: unknown) => (typeof value === 'string' && value.trim() ? value : null)
  const members = Array.isArray(data.members) ? data.members : []
  return {
    generatedAt: text(data.generatedAt) ?? new Date().toISOString(),
    members: members.map((value) => {
      const item = value && typeof value === 'object' ? value as Record<string, unknown> : {}
      const documentKey = text(item.documentKey)
      const documentMime = text(item.documentMime)
      const selfieKey = text(item.selfieKey)
      const selfieMime = text(item.selfieMime)
      return {
        userId: text(item.userId) ?? '',
        humanetId: text(item.humanetId) ?? '',
        firstName: text(item.firstName) ?? '',
        lastName: text(item.lastName) ?? '',
        email: text(item.email) ?? '',
        photoUrl: storedKeyUrl(config, item.photoKey, 'photo-profil'),
        kycStatus: text(item.kycStatus) ?? 'non_depose',
        documentType: text(item.documentType),
        documentUrl: documentKey && documentMime
          ? signStoredFileUrl(config, documentKey, documentMime, text(item.documentName) ?? 'piece-identite')
          : null,
        documentName: text(item.documentName),
        selfieUrl: selfieKey && selfieMime
          ? signStoredFileUrl(config, selfieKey, selfieMime, text(item.selfieName) ?? 'photo-faciale')
          : null,
        selfieName: text(item.selfieName),
        submittedAt: text(item.submittedAt),
        reviewedAt: text(item.reviewedAt),
        reviewerName: text(item.reviewerName),
        reviewNote: text(item.reviewNote),
      }
    }),
  }
}

function signLmsAssetUrl(config: ServerConfig, asset: LmsRawAsset) {
  return signStoredFileUrl(config, asset.storageKey, asset.mime, asset.originalName)
}

function withLmsAssetUrl(config: ServerConfig, raw: unknown): unknown {
  if (!raw || typeof raw !== 'object') return raw
  const asset = raw as Record<string, unknown>
  if (typeof asset.storageKey !== 'string' || typeof asset.mime !== 'string' || typeof asset.originalName !== 'string') return raw
  const { storageKey: _storageKey, ...rest } = asset
  return { ...rest, url: signLmsAssetUrl(config, asset as LmsRawAsset) }
}

function mapLmsAdminSnapshot(config: ServerConfig, raw: unknown) {
  if (!raw || typeof raw !== 'object') return raw
  const data = raw as Record<string, unknown>
  const courses = Array.isArray(data.courses) ? data.courses : []
  const assets = Array.isArray(data.assets) ? data.assets : []
  return {
    ...data,
    courses: courses.map((value) => {
      const course = value as Record<string, unknown>
      const modules = Array.isArray(course.modules) ? course.modules : []
      return {
        ...course,
        cover: withLmsAssetUrl(config, course.cover),
        images: Array.isArray(course.images) ? course.images.map((image) => withLmsAssetUrl(config, image)) : [],
        modules: modules.map((moduleValue) => {
          const moduleItem = moduleValue as Record<string, unknown>
          const lessons = Array.isArray(moduleItem.lessons) ? moduleItem.lessons : []
          return {
            ...moduleItem,
            lessons: lessons.map((lessonValue) => {
              const lesson = lessonValue as Record<string, unknown>
              return { ...lesson, asset: withLmsAssetUrl(config, lesson.asset) }
            }),
          }
        }),
      }
    }),
    assets: assets.map((asset) => withLmsAssetUrl(config, asset)),
  }
}

function mapLmsMemberSnapshot(config: ServerConfig, raw: unknown) {
  if (!raw || typeof raw !== 'object') return raw
  const data = raw as Record<string, unknown>
  const courses = Array.isArray(data.courses) ? data.courses : []
  return {
    ...data,
    courses: courses.map((value) => {
      const course = value as Record<string, unknown>
      const modules = Array.isArray(course.modules) ? course.modules : []
      return {
        ...course,
        cover: withLmsAssetUrl(config, course.cover),
        images: Array.isArray(course.images) ? course.images.map((image) => withLmsAssetUrl(config, image)) : [],
        modules: modules.map((moduleValue) => {
          const moduleItem = moduleValue as Record<string, unknown>
          const lessons = Array.isArray(moduleItem.lessons) ? moduleItem.lessons : []
          return {
            ...moduleItem,
            lessons: lessons.map((lessonValue) => {
              const lesson = lessonValue as Record<string, unknown>
              return { ...lesson, asset: withLmsAssetUrl(config, lesson.asset) }
            }),
          }
        }),
      }
    }),
  }
}

function readPositiveInt(value: string | undefined, fallback: number) {
  const parsed = Number(value)
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : fallback
}

function detectUploadedFile(header: Buffer) {
  if (header.subarray(0, 5).toString('ascii') === '%PDF-') return { kind: 'pdf' as const, mime: 'application/pdf', ext: 'pdf' }
  if (header.length >= 8 && header[0] === 0x89 && header[1] === 0x50 && header[2] === 0x4E && header[3] === 0x47
    && header[4] === 0x0D && header[5] === 0x0A && header[6] === 0x1A && header[7] === 0x0A) {
    return { kind: 'image' as const, mime: 'image/png', ext: 'png' }
  }
  if (header.length >= 3 && header[0] === 0xFF && header[1] === 0xD8 && header[2] === 0xFF) {
    return { kind: 'image' as const, mime: 'image/jpeg', ext: 'jpg' }
  }
  if (header.length >= 12 && header.subarray(0, 4).toString('ascii') === 'RIFF' && header.subarray(8, 12).toString('ascii') === 'WEBP') {
    return { kind: 'image' as const, mime: 'image/webp', ext: 'webp' }
  }
  if (header.length >= 8 && header.subarray(4, 8).toString('ascii') === 'ftyp') {
    return { kind: 'video' as const, mime: 'video/mp4', ext: 'mp4' }
  }
  if (header.length >= 4 && header[0] === 0x1A && header[1] === 0x45 && header[2] === 0xDF && header[3] === 0xA3) {
    return { kind: 'video' as const, mime: 'video/webm', ext: 'webm' }
  }
  return null
}

async function serveLmsFile(
  req: Request, res: ServerResponse, config: ServerConfig, storageDir: string,
) {
  const url = new URL(req.url ?? '/', 'http://localhost')
  const token = url.searchParams.get('token') ?? ''
  const [payload, signature, ...rest] = token.split('.')
  if (!payload || !signature || rest.length > 0 || !/^[A-Za-z0-9_-]+$/.test(payload) || !/^[A-Za-z0-9_-]{43}$/.test(signature)) {
    throw new RequestError(403, 'Lien de fichier invalide ou expiré.')
  }
  const expected = createHmac('sha256', config.signingKey).update(payload).digest()
  const provided = Buffer.from(signature, 'base64url')
  if (provided.length !== expected.length || !timingSafeEqual(expected, provided)) {
    throw new RequestError(403, 'Lien de fichier invalide ou expiré.')
  }
  let decoded: { k?: unknown; m?: unknown; n?: unknown; e?: unknown }
  try {
    decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as typeof decoded
  } catch {
    throw new RequestError(403, 'Lien de fichier invalide ou expiré.')
  }
  if (
    typeof decoded.k !== 'string' || !/^[a-f0-9-]{36}\.(mp4|webm|pdf|jpg|png|webp)$/.test(decoded.k)
    || typeof decoded.m !== 'string' || !['video/mp4', 'video/webm', 'application/pdf', 'image/jpeg', 'image/png', 'image/webp'].includes(decoded.m)
    || typeof decoded.n !== 'string' || typeof decoded.e !== 'number' || decoded.e < Math.floor(Date.now() / 1000)
  ) {
    throw new RequestError(403, 'Lien de fichier invalide ou expiré.')
  }
  const filePath = resolve(storageDir, decoded.k)
  if (!filePath.startsWith(storageDir + sep)) throw new RequestError(403, 'Lien de fichier invalide ou expiré.')
  const info = await stat(filePath).catch(() => null)
  if (!info?.isFile()) throw new RequestError(404, 'Fichier introuvable.')
  const safeName = decoded.n.replace(/[\r\n"\\]/g, '_').slice(0, 200) || 'fichier'
  const baseHeaders: Record<string, string> = {
    'Content-Type': decoded.m,
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'private, max-age=300',
    'Content-Disposition': `${url.searchParams.get('download') === '1' ? 'attachment' : 'inline'}; filename*=UTF-8''${encodeURIComponent(safeName)}`,
    'X-Content-Type-Options': 'nosniff',
  }
  const rangeHeader = req.headers.range
  let start = 0
  let end = info.size - 1
  let status = 200
  if (rangeHeader) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim())
    if (!match) {
      res.statusCode = 416
      res.setHeader('Content-Range', `bytes */${info.size}`)
      res.end()
      return
    }
    if (match[1] === '' && match[2] !== '') {
      const suffix = Number(match[2])
      start = Math.max(0, info.size - suffix)
    } else {
      start = Number(match[1] || 0)
      if (match[2]) end = Math.min(info.size - 1, Number(match[2]))
    }
    if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || start >= info.size) {
      res.statusCode = 416
      res.setHeader('Content-Range', `bytes */${info.size}`)
      res.end()
      return
    }
    status = 206
    baseHeaders['Content-Range'] = `bytes ${start}-${end}/${info.size}`
  }
  res.statusCode = status
  for (const [name, value] of Object.entries(baseHeaders)) res.setHeader(name, value)
  res.setHeader('Content-Length', end - start + 1)
  if (req.method === 'HEAD') {
    res.end()
    return
  }
  await new Promise<void>((resolvePromise, reject) => {
    createReadStream(filePath, { start, end })
      .on('error', reject)
      .on('end', resolvePromise)
      .pipe(res)
  })
}

function sendJson(res: ServerResponse, status: number, data: unknown) {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.end(JSON.stringify(data))
}

function redirect(res: ServerResponse, path: string) {
  res.statusCode = 303
  res.setHeader('Location', path)
  res.end()
}

function reportServiceError(operation: string, error: unknown) {
  const details = z.object({ status: z.number().optional(), code: z.string().optional() }).safeParse(error)
  console.error(`[portal] ${operation}`, details.success ? details.data : { error: 'service_error' })
}

function makeClient(req: Request, res: ServerResponse, config: AuthConfig) {
  return createServerClient(config.supabaseUrl.origin, config.anonKey, {
    cookieOptions: {
      httpOnly: true,
      secure: config.appUrl.protocol === 'https:',
      sameSite: 'lax',
      path: '/',
    },
    cookies: {
      getAll() {
        return parseCookieHeader(req.headers.cookie ?? '')
      },
      setAll(cookies) {
        const existing = res.getHeader('Set-Cookie')
        const previous = Array.isArray(existing) ? existing.map(String) : existing ? [String(existing)] : []
        res.setHeader('Set-Cookie', [
          ...previous,
          ...cookies.map(({ name, value, options }) => serializeCookieHeader(name, value, options)),
        ])
      },
    },
  })
}

function validLegalUrl(value: string | null): value is string {
  if (!value) return false
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && !url.username && !url.password
  } catch {
    return false
  }
}

async function getAvailability(client: ReturnType<typeof makeClient>, config: ServerConfig): Promise<PublicConfiguration> {
  const serverProof = createHmac('sha256', config.signingKey)
    .update('humanet-portal-configuration-v1')
    .digest('hex')
  const { data, error } = await client.rpc('portal_configuration', { server_proof: serverProof })
  if (error) {
    reportServiceError('Unable to read portal configuration', error)
    return { available: false, reason: 'unavailable' }
  }
  const parsed = databaseConfiguration.safeParse(data)
  if (!parsed.success) {
    reportServiceError('Invalid portal configuration', parsed.error)
    return { available: false, reason: 'unavailable' }
  }
  const settings = parsed.data[0]
  if (!settings.is_open) return { available: false, reason: 'closed' }
  if (!settings.server_key_valid) {
    reportServiceError('Server signing key does not match the database', null)
    return { available: false, reason: 'unavailable' }
  }
  if (
    !validLegalUrl(settings.terms_url) || !validLegalUrl(settings.privacy_url)
    || !settings.terms_version?.trim() || !settings.privacy_version?.trim()
  ) {
    reportServiceError('Legal documents are not configured', null)
    return { available: false, reason: 'unavailable' }
  }

  try {
    const response = await fetch(new URL('/auth/v1/settings', config.supabaseUrl), {
      headers: { apikey: config.anonKey },
      signal: AbortSignal.timeout(8000),
    })
    if (!response.ok) {
      reportServiceError('Unable to verify authentication settings', { status: response.status })
      return { available: false, reason: 'unavailable' }
    }
    const authSettings = z.object({
      mailer_autoconfirm: z.literal(false),
      external: z.object({ email: z.literal(true) }),
    }).safeParse(await response.json())
    if (!authSettings.success) {
      reportServiceError('Email confirmation is not configured', authSettings.error)
      return { available: false, reason: 'unavailable' }
    }
  } catch (error) {
    reportServiceError('Unable to verify authentication settings', error)
    return { available: false, reason: 'unavailable' }
  }

  return {
    available: true,
    termsUrl: settings.terms_url,
    privacyUrl: settings.privacy_url,
    termsVersion: settings.terms_version,
    privacyVersion: settings.privacy_version,
  }
}

async function readJson(req: Request, limit = 16 * 1024) {
  const contentType = req.headers['content-type']?.split(';', 1)[0].trim().toLowerCase()
  if (contentType !== 'application/json') {
    throw new RequestError(415, 'La requête doit être envoyée au format JSON.')
  }
  const declaredLength = Number(req.headers['content-length'] ?? 0)
  if (Number.isFinite(declaredLength) && declaredLength > limit) {
    throw new RequestError(413, 'La requête est trop volumineuse.')
  }

  let text: string
  if (req.body !== undefined) {
    text = typeof req.body === 'string' ? req.body : JSON.stringify(req.body)
    if (Buffer.byteLength(text) > limit) throw new RequestError(413, 'La requête est trop volumineuse.')
  } else {
    const chunks: Buffer[] = []
    let size = 0
    for await (const chunk of req) {
      const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
      size += buffer.length
      if (size > limit) throw new RequestError(413, 'La requête est trop volumineuse.')
      chunks.push(buffer)
    }
    text = Buffer.concat(chunks).toString('utf8')
  }

  try {
    return JSON.parse(text) as unknown
  } catch {
    throw new RequestError(400, 'La requête contient des données invalides.')
  }
}

function requireSameOrigin(req: Request, config: AuthConfig) {
  if (req.headers.origin !== config.appUrl.origin) {
    throw new RequestError(403, 'Origine de la requête non autorisée.')
  }
}

async function requireUser(client: ReturnType<typeof makeClient>): Promise<User> {
  const { data, error } = await client.auth.getUser()
  if (error) {
    if (error.name === 'AuthSessionMissingError' || error.status === 401 || error.status === 403) {
      throw new RequestError(401, 'Connectez-vous pour accéder à votre espace personnel.')
    }
    reportServiceError('Unable to verify the session', error)
    throw new RequestError(503, 'Le service de connexion est momentanément indisponible.')
  }
  if (!data.user?.email_confirmed_at || !data.user.email) {
    throw new RequestError(401, 'Confirmez votre adresse électronique puis connectez-vous.')
  }
  return data.user
}

async function readMember(client: ReturnType<typeof makeClient>, user: User, settings: OpenConfiguration, config: ServerConfig) {
  const profileResult = await client.from('member_profiles')
    .select('humanet_id,first_name,last_name,birth_date,country,city,phone,photo_key,terms_version,privacy_version,suspended_at')
    .eq('user_id', user.id)
    .maybeSingle()
  const applicationResult = await client.from('pdhf_applications')
    .select('status,submitted_at')
    .eq('user_id', user.id)
    .maybeSingle()

  if (profileResult.error || applicationResult.error) {
    reportServiceError('Unable to read member information', profileResult.error ?? applicationResult.error)
    throw new RequestError(503, 'Vos informations sont momentanément indisponibles.')
  }
  const profile = profileSchema.safeParse(profileResult.data)
  const application = applicationSchema.safeParse(applicationResult.data)
  if (!profile.success || !application.success || !user.email) {
    reportServiceError('Invalid or missing member information', null)
    throw new RequestError(503, 'Vos informations sont momentanément indisponibles.')
  }
  if (profile.data.suspended_at) {
    throw new RequestError(403, 'Votre compte est suspendu. Contactez la fondation pour plus d’informations.')
  }

  return memberSchema.parse({
    email: user.email,
    requiresUpdatedConsent: profile.data.terms_version !== settings.termsVersion
      || profile.data.privacy_version !== settings.privacyVersion,
    profile: {
      humanetId: profile.data.humanet_id,
      firstName: profile.data.first_name,
      lastName: profile.data.last_name,
      birthDate: profile.data.birth_date,
      country: profile.data.country,
      city: profile.data.city,
      phone: profile.data.phone,
      photoUrl: storedKeyUrl(config, profile.data.photo_key, 'photo-profil'),
    },
    application: application.data && {
      status: application.data.status,
      submittedAt: application.data.submitted_at,
    },
  })
}

async function requireCurrentMember(client: ReturnType<typeof makeClient>, user: User, settings: OpenConfiguration, config: ServerConfig) {
  const member = await readMember(client, user, settings, config)
  if (member.requiresUpdatedConsent) {
    throw new RequestError(409, 'Acceptez les conditions en vigueur avant de poursuivre.')
  }
  return member
}

function adminFailure(error: { code?: string; message?: string }, operation: string): never {
  if (error.code === '42501') throw new RequestError(403, 'Vous ne disposez pas des autorisations nécessaires.')
  if (error.code === '22023') {
    const message = error.message?.trim().slice(0, 300)
    throw new RequestError(400, message && /[\u00C0-\u017F]/.test(message) ? message : 'Vérifiez les informations saisies.')
  }
  if (error.code === '22P02' || error.code === '23514') {
    throw new RequestError(400, 'Vérifiez les informations saisies.')
  }
  reportServiceError(operation, error)
  throw new RequestError(503, 'Le service est momentanément indisponible. Réessayez plus tard.')
}

const ADMIN_COOKIE = 'humanet_admin_session'
const ADMIN_SESSION_SECONDS = 8 * 60 * 60
const ADMIN_ATTEMPT_LIMIT = 10
const ADMIN_ATTEMPT_WINDOW_MS = 10 * 60 * 1000
const CASHOUT_ATTEMPT_LIMIT = 8
const CASHOUT_ATTEMPT_WINDOW_MS = 10 * 60 * 1000

function hashSecret(value: string) {
  return createHash('sha256').update(value).digest('hex')
}

function readAdminCookie(req: Request) {
  const cookies = parseCookieHeader(req.headers.cookie ?? '')
  return cookies.find((cookie) => cookie.name === ADMIN_COOKIE)?.value ?? null
}

function appendCookie(res: ServerResponse, cookie: string) {
  const existing = res.getHeader('Set-Cookie')
  const previous = Array.isArray(existing) ? existing.map(String) : existing ? [String(existing)] : []
  res.setHeader('Set-Cookie', [...previous, cookie])
}

function setAdminCookie(res: ServerResponse, config: AuthConfig, token: string) {
  appendCookie(res, serializeCookieHeader(ADMIN_COOKIE, token, {
    httpOnly: true,
    secure: config.appUrl.protocol === 'https:',
    sameSite: 'strict',
    path: '/api/portal',
    maxAge: ADMIN_SESSION_SECONDS,
  }))
}

function clearAdminCookie(res: ServerResponse, config: AuthConfig) {
  appendCookie(res, serializeCookieHeader(ADMIN_COOKIE, '', {
    httpOnly: true,
    secure: config.appUrl.protocol === 'https:',
    sameSite: 'strict',
    path: '/api/portal',
    maxAge: 0,
  }))
}

function workspaceFailure(error: { code?: string }, operation: string): never {
  if (error.code === '42501') throw new RequestError(403, 'Vous ne disposez pas des autorisations nécessaires.')
  if (['22023', '22P02', '23514'].includes(error.code ?? '')) {
    throw new RequestError(400, 'Vérifiez les informations saisies.')
  }
  reportServiceError(operation, error)
  throw new RequestError(503, 'Le service est momentanément indisponible. Réessayez plus tard.')
}

async function requireLearningPermission(
  client: ReturnType<typeof makeClient>,
  config: ServerConfig,
  user: User,
  portal: LearningPortal,
  required: 'read' | 'learn' | 'manage',
) {
  const label = portal === 'save' ? 'SAVE' : 'SCI-DI'
  const rpc = portal === 'save' ? 'portal_save_permissions' : 'portal_scidi_permissions'
  const { data, error } = await client.rpc(rpc, signProof(config, `${portal}-permissions`, user.id))
  if (error) workspaceFailure(error, `Unable to verify ${label} permissions`)
  const permissions = savePermissionsSchema.safeParse(data)
  if (!permissions.success) {
    reportServiceError(`Invalid ${label} permissions`, permissions.error)
    throw new RequestError(503, `Votre espace ${label} est momentanément indisponible.`)
  }
  const { canLearn, canManage } = permissions.data
  if ((required === 'read' && !canLearn && !canManage)
    || (required === 'learn' && !canLearn) || (required === 'manage' && !canManage)) {
    throw new RequestError(403, 'Vous ne disposez pas des autorisations nécessaires.')
  }
}

function checkCurrentTerms(
  input: { termsVersion: string; privacyVersion: string },
  settings: OpenConfiguration,
) {
  if (input.termsVersion !== settings.termsVersion || input.privacyVersion !== settings.privacyVersion) {
    throw new RequestError(409, 'Les documents ont changé. Actualisez la page et prenez connaissance des nouvelles conditions.')
  }
}

function authFailure(error: { status?: number; code?: string }, operation: string): never {
  if (error.status === 429) throw new RequestError(429, 'Trop de tentatives. Veuillez réessayer plus tard.')
  if (!error.status || error.status >= 500) {
    reportServiceError(operation, error)
    throw new RequestError(503, 'Le service est momentanément indisponible. Réessayez plus tard.')
  }
  throw new RequestError(400, operation === 'sign-in'
    ? 'Adresse électronique ou mot de passe incorrect, ou adresse non confirmée.'
    : 'Impossible de créer le compte. Vérifiez vos informations ou essayez de vous connecter.')
}

export function createPortalHandler(env: Environment = process.env, confirmation = false) {
  const adminFailures = new Map<string, { count: number; resetAt: number }>()
  const cashoutFailures = new Map<string, { count: number; resetAt: number }>()
  const verifyCashoutPassword = async (
    client: ReturnType<typeof makeClient>,
    user: User,
    password: string,
  ) => {
    if (!user.email) throw new RequestError(400, 'Adresse électronique introuvable.')
    const now = Date.now()
    const attempt = cashoutFailures.get(user.id)
    if (attempt && attempt.resetAt > now && attempt.count >= CASHOUT_ATTEMPT_LIMIT) {
      throw new RequestError(429, 'Trop de tentatives. Réessayez dans quelques minutes.')
    }
    const { error } = await client.auth.signInWithPassword({ email: user.email, password })
    if (error) {
      if (error.status === 429) throw new RequestError(429, 'Trop de tentatives. Veuillez réessayer plus tard.')
      if (error.status && error.status < 500) {
        const active = attempt && attempt.resetAt > now
        cashoutFailures.set(user.id, {
          count: active ? attempt.count + 1 : 1,
          resetAt: active ? attempt.resetAt : now + CASHOUT_ATTEMPT_WINDOW_MS,
        })
        throw new RequestError(400, 'Mot de passe incorrect.')
      }
      reportServiceError('Unable to verify cashout password', error)
      throw new RequestError(503, 'Le service est momentanément indisponible. Réessayez plus tard.')
    }
    cashoutFailures.delete(user.id)
  }
  const lmsStorageDir = resolve(env.LMS_STORAGE_DIR ?? join(process.cwd(), 'storage'))
  const lmsLimits = {
    video: readPositiveInt(env.LMS_MAX_VIDEO_MB, 512) * 1024 * 1024,
    pdf: readPositiveInt(env.LMS_MAX_PDF_MB, 30) * 1024 * 1024,
    image: readPositiveInt(env.LMS_MAX_IMAGE_MB, 5) * 1024 * 1024,
  }
  return async function portalHandler(req: Request, res: ServerResponse) {
    res.setHeader('Cache-Control', 'private, no-store, max-age=0')
    res.setHeader('Vary', 'Cookie')
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader('X-Content-Type-Options', 'nosniff')

    try {
      const action = confirmation ? 'confirm' : new URL(req.url ?? '/', 'http://localhost').searchParams.get('action')
      const method = req.method ?? 'GET'
      const expectedMethod = ['config', 'member', 'workspace', 'network', 'genealogy', 'save', 'sci-di', 'confirm', 'admin-snapshot', 'admin-network', 'lms-admin', 'lms-member', 'lms-file', 'portal-entries', 'mindcoin', 'kyc', 'admin-mindcoin'].includes(action ?? '') ? 'GET' : 'POST'
      if (!(action === 'lms-file' && method === 'HEAD') && method !== expectedMethod) {
        throw new RequestError(405, 'Méthode non autorisée.')
      }

      if (action === 'signout') {
        const config = readAuthConfig(env)
        if (!config) throw new RequestError(503, 'Le service de déconnexion est momentanément indisponible.')
        requireSameOrigin(req, config)
        if (!z.strictObject({}).safeParse(await readJson(req)).success) {
          throw new RequestError(400, 'La requête contient des données inattendues.')
        }
        const client = makeClient(req, res, config)
        const { error } = await client.auth.signOut({ scope: 'local' })
        if (error) {
          reportServiceError('Unable to sign out', error)
          throw new RequestError(503, 'La déconnexion n’a pas pu être effectuée. Réessayez.')
        }
        return sendJson(res, 200, { message: 'Vous êtes déconnecté.' })
      }

      if (env.PORTAL_ENABLED !== 'true' || env.PORTAL_READINESS_CONFIRMED !== 'true') {
        if (action === 'config') return sendJson(res, 200, { available: false, reason: 'closed' })
        if (action === 'confirm') return redirect(res, '/connexion?confirmation=indisponible')
        throw new RequestError(503, 'Le service membre n’est pas encore ouvert.')
      }

      const config = readConfig(env)
      if (!config) {
        reportServiceError('Server configuration is incomplete', null)
        if (action === 'config') return sendJson(res, 200, { available: false, reason: 'unavailable' })
        if (action === 'confirm') return redirect(res, '/connexion?confirmation=indisponible')
        throw new RequestError(503, 'Le service membre est momentanément indisponible.')
      }
      if (action === 'lms-file') {
        await serveLmsFile(req, res, config, lmsStorageDir)
        return
      }
      const client = makeClient(req, res, config)
      const settings = await getAvailability(client, config)
      if (action === 'config') return sendJson(res, 200, settings)
      if (!settings.available) {
        if (action === 'confirm') return redirect(res, '/connexion?confirmation=indisponible')
        throw new RequestError(503, 'Le service membre est momentanément indisponible.')
      }

      if (action === 'confirm') {
        const parameters = new URL(req.url ?? '/', config.appUrl).searchParams
        const flow = parameters.get('flow')
        const failure = flow === 'recovery' ? '/connexion?recuperation=erreur' : '/connexion?confirmation=erreur'
        const tokenHash = parameters.get('token_hash')
        const type = parameters.get('type')
        let data: { user: User | null } | null = null
        let error: unknown = null
        if (tokenHash !== null) {
          if (
            !/^[a-zA-Z0-9_-]{16,512}$/.test(tokenHash)
            || !type || !['signup', 'recovery', 'email'].includes(type)
          ) return redirect(res, failure)
          const verified = await client.auth.verifyOtp({ token_hash: tokenHash, type: type as EmailOtpType })
          data = verified.data
          error = verified.error
        } else {
          const code = parameters.get('code')
          if (!code || !/^[a-zA-Z0-9._-]{1,2048}$/.test(code)) return redirect(res, failure)
          const exchanged = await client.auth.exchangeCodeForSession(code)
          data = exchanged.data
          error = exchanged.error
        }
        if (error || !data?.user?.email_confirmed_at) {
          if (error) reportServiceError('Email confirmation failed', error)
          return redirect(res, failure)
        }
        if (flow === 'recovery') return redirect(res, '/connexion?recuperation=ok')
        return redirect(res, '/espace-membre?confirmation=ok')
      }

      if (action === 'member') {
        const user = await requireUser(client)
        return sendJson(res, 200, await readMember(client, user, settings, config))
      }

      if (action === 'workspace') {
        const user = await requireUser(client)
        await requireCurrentMember(client, user, settings, config)
        const { data, error } = await client.rpc('portal_workspace_snapshot', signProof(config, 'workspace-read', user.id))
        if (error) workspaceFailure(error, 'Unable to read workspace')
        const workspace = workspaceSchema.safeParse(data)
        if (!workspace.success) {
          reportServiceError('Invalid workspace information', workspace.error)
          throw new RequestError(503, 'Votre espace est momentanément indisponible.')
        }
        return sendJson(res, 200, workspace.data)
      }

      if (action === 'network') {
        const user = await requireUser(client)
        await requireCurrentMember(client, user, settings, config)
        const { data, error } = await client.rpc('portal_network_snapshot', signProof(config, 'network-read', user.id))
        if (error) workspaceFailure(error, 'Unable to read network')
        const network = networkSnapshotSchema.safeParse(mapPhotoKeys(config, data))
        if (!network.success) {
          reportServiceError('Invalid network information', network.error)
          throw new RequestError(503, 'Votre réseau est momentanément indisponible.')
        }
        return sendJson(res, 200, network.data)
      }

      if (action === 'lms-member') {
        const user = await requireUser(client)
        await requireCurrentMember(client, user, settings, config)
        const { data, error } = await client.rpc('portal_lms_member_snapshot', signProof(config, 'lms-member-read', user.id))
        if (error) adminFailure(error, 'Unable to read LMS member snapshot')
        const snapshot = lmsMemberSnapshotSchema.safeParse(mapLmsMemberSnapshot(config, data))
        if (!snapshot.success) {
          reportServiceError('Invalid LMS member snapshot', snapshot.error)
          throw new RequestError(503, 'Vos formations sont momentanément indisponibles.')
        }
        return sendJson(res, 200, snapshot.data)
      }

      if (action === 'genealogy') {
        const user = await requireUser(client)
        await requireCurrentMember(client, user, settings, config)
        const { data, error } = await client.rpc('portal_genealogy_snapshot', signProof(config, 'genealogy-read', user.id))
        if (error) workspaceFailure(error, 'Unable to read genealogy')
        const genealogy = genealogySnapshotSchema.safeParse(mapPhotoKeys(config, data))
        if (!genealogy.success) {
          reportServiceError('Invalid genealogy information', genealogy.error)
          throw new RequestError(503, 'Votre généalogie est momentanément indisponible.')
        }
        return sendJson(res, 200, genealogy.data)
      }

      if (action === 'portal-entries') {
        const user = await requireUser(client)
        await requireCurrentMember(client, user, settings, config)
        const { data, error } = await client.rpc('portal_entries_snapshot', signProof(config, 'portal-entries-read', user.id))
        if (error) adminFailure(error, 'Unable to read portal entries')
        const entries = portalEntriesSnapshotSchema.safeParse(data)
        if (!entries.success) {
          reportServiceError('Invalid portal entries snapshot', entries.error)
          throw new RequestError(503, 'Vos documents sont momentanément indisponibles.')
        }
        return sendJson(res, 200, entries.data)
      }

      if (action === 'mindcoin') {
        const user = await requireUser(client)
        await requireCurrentMember(client, user, settings, config)
        const { data, error } = await client.rpc('portal_mindcoin_snapshot', signProof(config, 'mindcoin-read', user.id))
        if (error) adminFailure(error, 'Unable to read mindcoin snapshot')
        const snapshot = mindcoinSnapshotSchema.safeParse(data)
        if (!snapshot.success) {
          reportServiceError('Invalid mindcoin snapshot', snapshot.error)
          throw new RequestError(503, 'Votre espace MindCoin est momentanément indisponible.')
        }
        return sendJson(res, 200, snapshot.data)
      }

      if (action === 'kyc') {
        const user = await requireUser(client)
        await requireCurrentMember(client, user, settings, config)
        const { data, error } = await client.rpc('portal_kyc_snapshot', signProof(config, 'kyc-read', user.id))
        if (error) adminFailure(error, 'Unable to read kyc snapshot')
        const snapshot = kycSnapshotSchema.safeParse(mapKycSnapshot(config, data))
        if (!snapshot.success) {
          reportServiceError('Invalid kyc snapshot', snapshot.error)
          throw new RequestError(503, 'Votre dossier de vérification est momentanément indisponible.')
        }
        return sendJson(res, 200, snapshot.data)
      }

      if (action === 'admin-session') {
        requireSameOrigin(req, config)
        const user = await requireUser(client)
        if (!z.strictObject({}).safeParse(await readJson(req)).success) {
          throw new RequestError(400, 'La requête contient des données inattendues.')
        }
        const now = Date.now()
        const attempt = adminFailures.get(user.id)
        if (attempt && attempt.resetAt > now && attempt.count >= ADMIN_ATTEMPT_LIMIT) {
          throw new RequestError(429, 'Trop de tentatives. Réessayez dans quelques minutes.')
        }
        const token = randomBytes(32).toString('hex')
        const { data, error } = await client.rpc('portal_admin_session_open', signProof(config, 'admin-session-open', user.id, { sessionHash: hashSecret(token) }))
        if (error) {
          if (error.code === '42501') {
            const active = attempt && attempt.resetAt > now
            adminFailures.set(user.id, {
              count: active ? attempt.count + 1 : 1,
              resetAt: active ? attempt.resetAt : now + ADMIN_ATTEMPT_WINDOW_MS,
            })
          }
          adminFailure(error, 'Unable to open admin session')
        }
        adminFailures.delete(user.id)
        setAdminCookie(res, config, token)
        return sendJson(res, 200, data)
      }

      if (action === 'admin-signout') {
        requireSameOrigin(req, config)
        if (!z.strictObject({}).safeParse(await readJson(req)).success) {
          throw new RequestError(400, 'La requête contient des données inattendues.')
        }
        const token = readAdminCookie(req)
        if (token && /^[a-f0-9]{64}$/.test(token)) {
          try {
            const { data } = await client.auth.getUser()
            if (data.user) {
              await client.rpc('portal_admin_session_close', signProof(config, 'admin-session-close', data.user.id, { sessionHash: hashSecret(token) }))
            }
          } catch {
            // Le cookie est effacé même si la révocation côté base échoue.
          }
        }
        clearAdminCookie(res, config)
        return sendJson(res, 200, { message: 'Session administrateur fermée.' })
      }

      if (action === 'admin-snapshot') {
        const user = await requireUser(client)
        const token = readAdminCookie(req)
        if (!token || !/^[a-f0-9]{64}$/.test(token)) {
          throw new RequestError(401, 'Session administrateur requise.')
        }
        const { data, error } = await client.rpc('portal_admin_snapshot', signProof(config, 'admin-snapshot', user.id, { sessionHash: hashSecret(token) }))
        if (error) {
          if (error.code === '42501') {
            clearAdminCookie(res, config)
            throw new RequestError(401, 'Votre session administrateur n’est plus valide. Reconnectez-vous.')
          }
          adminFailure(error, 'Unable to read admin snapshot')
        }
        const kycResult = await client.rpc('portal_admin_kyc_snapshot', signProof(config, 'admin-kyc-snapshot', user.id, { sessionHash: hashSecret(token) }))
        const kyc = kycResult.error ? null : mapAdminKycSnapshot(config, kycResult.data)
        let payload: unknown = data
        if (payload && typeof payload === 'object') {
          const record = payload as Record<string, unknown>
          const photos = new Map<string, string | null>()
          if (kyc) {
            for (const entry of kyc.members) photos.set(entry.userId, entry.photoUrl)
          }
          payload = {
            ...record,
            kyc,
            members: Array.isArray(record.members)
              ? record.members.map((value) => {
                const member = value && typeof value === 'object' ? value as Record<string, unknown> : {}
                return {
                  ...member,
                  photoUrl: typeof member.userId === 'string' ? photos.get(member.userId) ?? null : null,
                }
              })
              : record.members,
          }
        }
        return sendJson(res, 200, payload)
      }

      if (action === 'admin-network') {
        const user = await requireUser(client)
        const token = readAdminCookie(req)
        if (!token || !/^[a-f0-9]{64}$/.test(token)) {
          throw new RequestError(401, 'Session administrateur requise.')
        }
        const { data, error } = await client.rpc('portal_admin_network_snapshot', signProof(config, 'admin-network-snapshot', user.id, { sessionHash: hashSecret(token) }))
        if (error) {
          if (error.code === '42501') {
            clearAdminCookie(res, config)
            throw new RequestError(401, 'Votre session administrateur n’est plus valide. Reconnectez-vous.')
          }
          adminFailure(error, 'Unable to read admin network')
        }
        return sendJson(res, 200, mapPhotoKeys(config, data))
      }

      if (action === 'admin-mindcoin') {
        const user = await requireUser(client)
        const token = readAdminCookie(req)
        if (!token || !/^[a-f0-9]{64}$/.test(token)) {
          throw new RequestError(401, 'Session administrateur requise.')
        }
        const { data, error } = await client.rpc('portal_admin_mindcoin_snapshot', signProof(config, 'admin-mindcoin-snapshot', user.id, { sessionHash: hashSecret(token) }))
        if (error) {
          if (error.code === '42501') {
            clearAdminCookie(res, config)
            throw new RequestError(401, 'Votre session administrateur n’est plus valide. Reconnectez-vous.')
          }
          adminFailure(error, 'Unable to read admin mindcoin snapshot')
        }
        const snapshot = adminMindcoinSnapshotSchema.safeParse(data)
        if (!snapshot.success) {
          reportServiceError('Invalid admin mindcoin snapshot', snapshot.error)
          throw new RequestError(503, 'Les informations MindCoin sont momentanément indisponibles.')
        }
        return sendJson(res, 200, snapshot.data)
      }

      if (action === 'lms-admin') {
        const user = await requireUser(client)
        const token = readAdminCookie(req)
        if (!token || !/^[a-f0-9]{64}$/.test(token)) {
          throw new RequestError(401, 'Session administrateur requise.')
        }
        const { data, error } = await client.rpc('portal_lms_admin_snapshot', signProof(config, 'admin-lms-snapshot', user.id, { sessionHash: hashSecret(token) }))
        if (error) {
          if (error.code === '42501') {
            clearAdminCookie(res, config)
            throw new RequestError(401, 'Votre session administrateur n’est plus valide. Reconnectez-vous.')
          }
          adminFailure(error, 'Unable to read LMS admin snapshot')
        }
        const snapshot = lmsAdminSnapshotSchema.safeParse(mapLmsAdminSnapshot(config, data))
        if (!snapshot.success) {
          reportServiceError('Invalid LMS admin snapshot', snapshot.error)
          throw new RequestError(503, 'Les informations de formation sont momentanément indisponibles.')
        }
        return sendJson(res, 200, snapshot.data)
      }

      if (action === 'admin-command') {
        requireSameOrigin(req, config)
        const user = await requireUser(client)
        const token = readAdminCookie(req)
        if (!token || !/^[a-f0-9]{64}$/.test(token)) {
          throw new RequestError(401, 'Session administrateur requise.')
        }
        const parsed = adminCommandSchema.safeParse(await readJson(req))
        if (!parsed.success) {
          throw new RequestError(400, parsed.error.issues[0]?.message ?? 'Vérifiez les informations saisies.')
        }
        const { kind, ...values } = parsed.data
        const rpc = kind === 'network-sponsor-correct' ? 'portal_admin_network_correct' : 'portal_admin_command'
        const operation = kind.startsWith('admin-') ? kind : `admin-${kind}`
        const { data, error } = await client.rpc(rpc, signProof(config, operation, user.id, { ...values, sessionHash: hashSecret(token) }))
        if (error) adminFailure(error, `Unable to run admin command ${kind}`)
        return sendJson(res, 200, data ?? { message: 'La modification a été enregistrée.' })
      }

      if (action === 'save' || action === 'sci-di') {
        const label = action === 'save' ? 'SAVE' : 'SCI-DI'
        const user = await requireUser(client)
        await requireCurrentMember(client, user, settings, config)
        await requireLearningPermission(client, config, user, action, 'read')
        const rpc = action === 'save' ? 'portal_save_snapshot' : 'portal_scidi_snapshot'
        const { data, error } = await client.rpc(rpc, signProof(config, `${action}-read`, user.id))
        if (error) workspaceFailure(error, `Unable to read ${label}`)
        const learning = (action === 'save' ? saveWorkspaceSchema : sciDiWorkspaceSchema).safeParse(data)
        if (!learning.success) {
          reportServiceError(`Invalid ${label} information`, learning.error)
          throw new RequestError(503, `Votre espace ${label} est momentanément indisponible.`)
        }
        return sendJson(res, 200, learning.data)
      }

      if (action === 'lms-admin-command') {
        requireSameOrigin(req, config)
        const user = await requireUser(client)
        const token = readAdminCookie(req)
        if (!token || !/^[a-f0-9]{64}$/.test(token)) {
          throw new RequestError(401, 'Session administrateur requise.')
        }
        const parsed = lmsAdminCommandSchema.safeParse(await readJson(req, 256 * 1024))
        if (!parsed.success) {
          throw new RequestError(400, parsed.error.issues[0]?.message ?? 'Vérifiez les informations saisies.')
        }
        const { kind, ...values } = parsed.data
        const command = kind as LmsAdminCommand['kind']
        const rpcValues: Record<string, unknown> = { ...values }
        if (command === 'lesson-save') {
          rpcValues.kind = rpcValues.lessonKind
          delete rpcValues.lessonKind
        }
        const { data, error } = await client.rpc('portal_lms_admin_command', signProof(config, `admin-lms-${command}`, user.id, { ...rpcValues, sessionHash: hashSecret(token) }))
        if (error) adminFailure(error, `Unable to run LMS admin command ${command}`)
        if (command === 'asset-delete' && data && typeof data === 'object' && typeof (data as { storageKey?: unknown }).storageKey === 'string') {
          const storageKey = (data as { storageKey: string }).storageKey
          if (/^[a-f0-9-]{36}\.(mp4|webm|pdf|jpg|png|webp)$/.test(storageKey)) {
            await rm(join(lmsStorageDir, storageKey), { force: true }).catch(() => undefined)
          }
          return sendJson(res, 200, { deleted: true })
        }
        return sendJson(res, 200, data ?? { message: 'La modification a été enregistrée.' })
      }

      if (action === 'lms-upload') {
        requireSameOrigin(req, config)
        const user = await requireUser(client)
        const token = readAdminCookie(req)
        if (!token || !/^[a-f0-9]{64}$/.test(token)) {
          throw new RequestError(401, 'Session administrateur requise.')
        }
        const ping = await client.rpc('portal_lms_admin_ping', signProof(config, 'admin-lms-ping', user.id, { sessionHash: hashSecret(token) }))
        if (ping.error) {
          if (ping.error.code === '42501') clearAdminCookie(res, config)
          adminFailure(ping.error, 'Unable to verify LMS upload permission')
        }
        const kind = String(req.headers['x-lms-kind'] ?? '')
        if (!['video', 'pdf', 'image'].includes(kind)) {
          throw new RequestError(400, 'Type de fichier non autorisé.')
        }
        let originalName = 'fichier'
        try {
          originalName = basename(decodeURIComponent(String(req.headers['x-lms-filename'] ?? '')))
        } catch {
          originalName = 'fichier'
        }
        originalName = [...originalName].filter((character) => {
          const code = character.charCodeAt(0)
          return code >= 32 && code !== 127
        }).join('').trim().slice(0, 255) || 'fichier'
        const extension = extname(originalName).slice(1).toLowerCase()
        const declaredMime = String(req.headers['content-type'] ?? '').split(';', 1)[0].trim().toLowerCase()
        const allowed: Record<string, { mimes: string[]; extensions: string[]; limit: number }> = {
          video: { mimes: ['video/mp4', 'video/webm'], extensions: ['mp4', 'webm'], limit: lmsLimits.video },
          pdf: { mimes: ['application/pdf'], extensions: ['pdf'], limit: lmsLimits.pdf },
          image: { mimes: ['image/jpeg', 'image/png', 'image/webp'], extensions: ['jpg', 'jpeg', 'png', 'webp'], limit: lmsLimits.image },
        }
        const rules = allowed[kind]
        if (!rules.mimes.includes(declaredMime) || !rules.extensions.includes(extension)) {
          throw new RequestError(400, 'Format de fichier non autorisé. Utilisez un fichier dont le type et l’extension correspondent.')
        }
        const declaredLength = Number(req.headers['content-length'] ?? 0)
        if (Number.isFinite(declaredLength) && declaredLength > rules.limit) {
          throw new RequestError(413, 'Le fichier dépasse la taille maximale autorisée.')
        }
        await mkdir(lmsStorageDir, { recursive: true, mode: 0o700 })
        const assetId = randomUUID()
        const tempPath = join(lmsStorageDir, `.upload-${assetId}.tmp`)
        const out = createWriteStream(tempPath, { mode: 0o600 })
        let size = 0
        try {
          for await (const chunk of req) {
            const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
            size += buffer.length
            if (size > rules.limit) throw new RequestError(413, 'Le fichier dépasse la taille maximale autorisée.')
            if (!out.write(buffer)) await once(out, 'drain')
          }
          if (size === 0) throw new RequestError(400, 'Le fichier est vide.')
          const finished = once(out, 'finish')
          out.end()
          await finished
        } catch (error) {
          out.destroy()
          await rm(tempPath, { force: true }).catch(() => undefined)
          throw error
        }
        const handle = await open(tempPath, 'r')
        const header = Buffer.alloc(16)
        const { bytesRead } = await handle.read(header, 0, 16, 0)
        await handle.close()
        const detected = detectUploadedFile(header.subarray(0, bytesRead))
        if (!detected || detected.kind !== kind || detected.mime !== declaredMime || (detected.ext === 'jpg' ? !['jpg', 'jpeg'].includes(extension) : extension !== detected.ext)) {
          await rm(tempPath, { force: true }).catch(() => undefined)
          throw new RequestError(400, 'Le contenu réel du fichier ne correspond pas au format annoncé.')
        }
        const storageKey = `${assetId}.${detected.ext}`
        const finalPath = join(lmsStorageDir, storageKey)
        await rename(tempPath, finalPath)
        const rawDuration = Number(req.headers['x-lms-duration'] ?? 0)
        const durationSeconds = kind === 'video' && Number.isFinite(rawDuration) ? Math.min(86400, Math.max(0, Math.round(rawDuration))) : 0
        const registered = await client.rpc('portal_lms_asset_register', signProof(config, 'admin-lms-asset-register', user.id, {
          sessionHash: hashSecret(token), assetId, storageKey, kind, mime: detected.mime,
          originalName, sizeBytes: size, durationSeconds,
        }))
        if (registered.error) {
          await rm(finalPath, { force: true }).catch(() => undefined)
          adminFailure(registered.error, 'Unable to register LMS asset')
        }
        const asset = lmsAdminSnapshotSchema.shape.assets.element.safeParse(withLmsAssetUrl(config, registered.data))
        if (!asset.success) {
          await rm(finalPath, { force: true }).catch(() => undefined)
          reportServiceError('Invalid LMS asset response', asset.error)
          throw new RequestError(503, 'Le fichier a été enregistré mais sa réponse est invalide.')
        }
        return sendJson(res, 201, { asset: asset.data })
      }

      if (action === 'kyc-upload') {
        requireSameOrigin(req, config)
        const user = await requireUser(client)
        await requireCurrentMember(client, user, settings, config)
        const kind = String(req.headers['x-kyc-kind'] ?? '')
        if (!['document', 'selfie', 'profile-photo'].includes(kind)) {
          throw new RequestError(400, 'Type de pièce non autorisé.')
        }
        const adminTarget = String(req.headers['x-admin-target-user'] ?? '').trim()
        let adminTargetToken: string | null = null
        if (adminTarget) {
          if (kind !== 'profile-photo') throw new RequestError(400, 'Type de pièce non autorisé.')
          if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(adminTarget)) {
            throw new RequestError(400, 'Membre introuvable.')
          }
          const token = readAdminCookie(req)
          if (!token || !/^[a-f0-9]{64}$/.test(token)) {
            throw new RequestError(401, 'Session administrateur requise.')
          }
          adminTargetToken = token
        }
        const documentType = String(req.headers['x-kyc-document-type'] ?? '')
        if (kind === 'document' && !['cni', 'passeport'].includes(documentType)) {
          throw new RequestError(400, 'Choisissez le type de pièce : carte d’identité ou passeport.')
        }
        let originalName = 'fichier'
        try {
          originalName = basename(decodeURIComponent(String(req.headers['x-kyc-filename'] ?? '')))
        } catch {
          originalName = 'fichier'
        }
        originalName = [...originalName].filter((character) => {
          const code = character.charCodeAt(0)
          return code >= 32 && code !== 127
        }).join('').trim().slice(0, 255) || 'fichier'
        const extension = extname(originalName).slice(1).toLowerCase()
        const declaredMime = String(req.headers['content-type'] ?? '').split(';', 1)[0].trim().toLowerCase()
        const imageMimes = ['image/jpeg', 'image/png', 'image/webp']
        const imageExtensions = ['jpg', 'jpeg', 'png', 'webp']
        const allowed = kind === 'document'
          ? { mimes: ['application/pdf', ...imageMimes], extensions: ['pdf', ...imageExtensions], limit: Math.min(lmsLimits.pdf, 10 * 1024 * 1024) }
          : { mimes: imageMimes, extensions: imageExtensions, limit: lmsLimits.image }
        if (!allowed.mimes.includes(declaredMime) || !allowed.extensions.includes(extension)) {
          throw new RequestError(400, kind === 'document'
            ? 'Format non autorisé. Utilisez un PDF ou une image JPEG, PNG ou WebP.'
            : 'Format non autorisé. Utilisez une image JPEG, PNG ou WebP.')
        }
        const declaredLength = Number(req.headers['content-length'] ?? 0)
        if (Number.isFinite(declaredLength) && declaredLength > allowed.limit) {
          throw new RequestError(413, 'Le fichier dépasse la taille maximale autorisée.')
        }
        await mkdir(lmsStorageDir, { recursive: true, mode: 0o700 })
        const fileId = randomUUID()
        const tempPath = join(lmsStorageDir, `.upload-${fileId}.tmp`)
        const out = createWriteStream(tempPath, { mode: 0o600 })
        let size = 0
        try {
          for await (const chunk of req) {
            const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
            size += buffer.length
            if (size > allowed.limit) throw new RequestError(413, 'Le fichier dépasse la taille maximale autorisée.')
            if (!out.write(buffer)) await once(out, 'drain')
          }
          if (size === 0) throw new RequestError(400, 'Le fichier est vide.')
          const finished = once(out, 'finish')
          out.end()
          await finished
        } catch (uploadError) {
          out.destroy()
          await rm(tempPath, { force: true }).catch(() => undefined)
          throw uploadError
        }
        const handle = await open(tempPath, 'r')
        const header = Buffer.alloc(16)
        const { bytesRead } = await handle.read(header, 0, 16, 0)
        await handle.close()
        const detected = detectUploadedFile(header.subarray(0, bytesRead))
        const expectedTypes = kind === 'document' ? ['pdf', 'image'] : ['image']
        if (!detected || !expectedTypes.includes(detected.kind) || detected.mime !== declaredMime
          || (detected.ext === 'jpg' ? !['jpg', 'jpeg'].includes(extension) : extension !== detected.ext)) {
          await rm(tempPath, { force: true }).catch(() => undefined)
          throw new RequestError(400, 'Le contenu réel du fichier ne correspond pas au format annoncé.')
        }
        const storageKey = `${fileId}.${detected.ext}`
        const finalPath = join(lmsStorageDir, storageKey)
        await rename(tempPath, finalPath)
        const registered = adminTarget && adminTargetToken
          ? await client.rpc('portal_admin_profile_photo_set', signProof(config, 'admin-profile-photo-set', user.id, {
            userId: adminTarget, storageKey, mime: detected.mime, originalName, sessionHash: hashSecret(adminTargetToken),
          }))
          : kind === 'profile-photo'
            ? await client.rpc('portal_profile_photo_set', signProof(config, 'profile-photo-set', user.id, {
              storageKey, mime: detected.mime, originalName,
            }))
            : await client.rpc('portal_kyc_register_file', signProof(config, 'kyc-register-file', user.id, {
              kind, documentType: kind === 'document' ? documentType : null, storageKey, mime: detected.mime, originalName,
            }))
        if (registered.error) {
          await rm(finalPath, { force: true }).catch(() => undefined)
          if (registered.error.code === '22023') throw new RequestError(400, registered.error.message)
          adminFailure(registered.error, 'Unable to register KYC file')
        }
        const registeredData = registered.data && typeof registered.data === 'object'
          ? registered.data as { previousKey?: unknown; replacedKey?: unknown }
          : {}
        const replacedKey = typeof registeredData.previousKey === 'string'
          ? registeredData.previousKey
          : typeof registeredData.replacedKey === 'string'
            ? registeredData.replacedKey
            : null
        if (replacedKey && replacedKey !== storageKey && /^[a-f0-9-]{36}\.(pdf|jpg|jpeg|png|webp)$/.test(replacedKey)) {
          await rm(join(lmsStorageDir, replacedKey), { force: true }).catch(() => undefined)
        }
        return sendJson(res, 201, {
          message: kind === 'profile-photo' ? 'Photo de profil enregistrée.' : 'Pièce enregistrée.',
        })
      }

      if (action === 'lms-member-command') {
        requireSameOrigin(req, config)
        const user = await requireUser(client)
        await requireCurrentMember(client, user, settings, config)
        const parsed = lmsMemberCommandSchema.safeParse(await readJson(req))
        if (!parsed.success) {
          throw new RequestError(400, parsed.error.issues[0]?.message ?? 'Vérifiez les informations saisies.')
        }
        const { kind, ...values } = parsed.data
        const { data, error } = await client.rpc('portal_lms_member_command', signProof(config, kind, user.id, values))
        if (error) adminFailure(error, `Unable to run LMS member command ${kind}`)
        return sendJson(res, 200, data ?? { message: 'La modification a été enregistrée.' })
      }

      if (![
        'signup', 'signin', 'forgot-password', 'resend-confirmation', 'reset-password',
        'application', 'consent', 'profile', 'workspace-write', 'save-write', 'sci-di-write',
        'portal-entries-write', 'mindcoin-cashout-ticket', 'mindcoin-cashout-confirm', 'admin-mindcoin-command',
        'kyc-submit', 'admin-kyc-command',
      ].includes(action ?? '')) {
        throw new RequestError(404, 'Service introuvable.')
      }
      requireSameOrigin(req, config)
      const body = await readJson(req, action === 'portal-entries-write' ? 64 * 1024 : undefined)

      if (action === 'forgot-password') {
        const parsed = emailOnlySchema.safeParse(body)
        if (!parsed.success) throw new RequestError(400, parsed.error.issues[0]?.message ?? 'Indiquez une adresse électronique valide.')
        const { error } = await client.auth.resetPasswordForEmail(parsed.data.email, {
          redirectTo: new URL('/api/confirm?flow=recovery', config.appUrl).href,
        })
        if (error?.status === 429) throw new RequestError(429, 'Trop de tentatives. Veuillez réessayer plus tard.')
        if (error && (!error.status || error.status >= 500)) {
          reportServiceError('Unable to send password reset', error)
          throw new RequestError(503, 'Le service est momentanément indisponible. Réessayez plus tard.')
        }
        return sendJson(res, 200, { message: 'Si cette adresse correspond à un compte, un message de réinitialisation vous sera envoyé.' })
      }

      if (action === 'resend-confirmation') {
        const parsed = emailOnlySchema.safeParse(body)
        if (!parsed.success) throw new RequestError(400, parsed.error.issues[0]?.message ?? 'Indiquez une adresse électronique valide.')
        const { error } = await client.auth.resend({
          type: 'signup',
          email: parsed.data.email,
          options: { emailRedirectTo: new URL('/api/confirm', config.appUrl).href },
        })
        if (error?.status === 429) throw new RequestError(429, 'Trop de tentatives. Veuillez réessayer plus tard.')
        if (error && (!error.status || error.status >= 500)) {
          reportServiceError('Unable to resend confirmation', error)
          throw new RequestError(503, 'Le service est momentanément indisponible. Réessayez plus tard.')
        }
        return sendJson(res, 200, { message: 'Si cette adresse correspond à un compte non confirmé, un nouveau message vous sera envoyé.' })
      }

      if (action === 'signup') {
        const parsed = registrationSchema.safeParse(body)
        if (!parsed.success) throw new RequestError(400, parsed.error.issues[0]?.message ?? 'Vérifiez les informations saisies.')
        checkCurrentTerms(parsed.data, settings)
        const { email, password, ...metadata } = parsed.data
        const proof = signProof(config, 'signup', email, metadata)
        const { data, error } = await client.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: new URL('/api/confirm', config.appUrl).href,
            data: {
              registrationPayload: proof.proof_payload,
              registrationSignature: proof.proof_signature,
            },
          },
        })
        if (error) authFailure(error, 'sign-up')
        if (data.session) {
          const signOut = await client.auth.signOut()
          if (signOut.error) reportServiceError('Unable to clear an unexpected session', signOut.error)
          reportServiceError('Authentication unexpectedly skipped email confirmation', null)
          throw new RequestError(503, 'La confirmation des adresses électroniques doit être configurée.')
        }
        return sendJson(res, 201, { message: 'Si cette adresse peut être utilisée, un message de confirmation vous sera envoyé.' })
      }

      if (action === 'signin') {
        const parsed = signInSchema.safeParse(body)
        if (!parsed.success) throw new RequestError(400, parsed.error.issues[0]?.message ?? 'Vérifiez les informations saisies.')
        const { data, error } = await client.auth.signInWithPassword(parsed.data)
        if (error) authFailure(error, 'sign-in')
        if (!data.user?.email_confirmed_at) {
          const signOut = await client.auth.signOut()
          if (signOut.error) reportServiceError('Unable to clear an unverified session', signOut.error)
          throw new RequestError(401, 'Confirmez votre adresse électronique puis connectez-vous.')
        }
        return sendJson(res, 200, { message: 'Connexion réussie.' })
      }

      if (action === 'application' && !z.strictObject({}).safeParse(body).success) {
        throw new RequestError(400, 'La requête contient des données inattendues.')
      }
      const user = await requireUser(client)

      if (action === 'reset-password') {
        const parsed = resetPasswordSchema.safeParse(body)
        if (!parsed.success) throw new RequestError(400, parsed.error.issues[0]?.message ?? 'Vérifiez le mot de passe saisi.')
        const { error } = await client.auth.updateUser({ password: parsed.data.password })
        if (error) {
          if (error.status === 429) throw new RequestError(429, 'Trop de tentatives. Veuillez réessayer plus tard.')
          if (!error.status || error.status >= 500) {
            reportServiceError('Unable to reset password', error)
            throw new RequestError(503, 'Le service est momentanément indisponible. Réessayez plus tard.')
          }
          throw new RequestError(400, 'Le mot de passe n’a pas pu être modifié. Demandez un nouveau lien.')
        }
        return sendJson(res, 200, { message: 'Votre mot de passe a été modifié.' })
      }

      if (action === 'consent') {
        const parsed = consentSchema.safeParse(body)
        if (!parsed.success) throw new RequestError(400, 'Acceptez les documents en vigueur pour continuer.')
        checkCurrentTerms(parsed.data, settings)
        const { error } = await client.rpc('portal_accept_terms', signProof(config, 'consent', user.id, parsed.data))
        if (error) {
          reportServiceError('Unable to record consent', error)
          throw new RequestError(503, 'Votre accord n’a pas pu être enregistré. Réessayez.')
        }
        return sendJson(res, 200, { message: 'Votre accord a été enregistré.' })
      }

      if (action === 'profile') {
        const parsed = profileUpdateSchema.safeParse(body)
        if (!parsed.success) throw new RequestError(400, parsed.error.issues[0]?.message ?? 'Vérifiez les informations saisies.')
        await requireCurrentMember(client, user, settings, config)
        const { error } = await client.rpc('portal_profile_update', signProof(config, 'member-profile-update', user.id, parsed.data))
        if (error) {
          if (error.code === '22023') throw new RequestError(400, error.message)
          workspaceFailure(error, 'Unable to update member profile')
        }
        return sendJson(res, 200, await readMember(client, user, settings, config))
      }

      if (action === 'mindcoin-cashout-ticket') {
        const parsed = mindcoinCashoutTicketSchema.safeParse(body)
        if (!parsed.success) throw new RequestError(400, parsed.error.issues[0]?.message ?? 'Vérifiez les informations saisies.')
        await requireCurrentMember(client, user, settings, config)
        await verifyCashoutPassword(client, user, parsed.data.password)
        const { data, error } = await client.rpc('portal_mindcoin_cashout_ticket', signProof(config, 'mindcoin-cashout-ticket', user.id))
        if (error) adminFailure(error, 'Unable to issue mindcoin cashout ticket')
        const ticket = mindcoinTicketSchema.safeParse(data)
        if (!ticket.success) {
          reportServiceError('Invalid mindcoin cashout ticket', ticket.error)
          throw new RequestError(503, 'Le ticket de décaissement reçu est invalide.')
        }
        return sendJson(res, 200, ticket.data)
      }

      if (action === 'mindcoin-cashout-confirm') {
        const parsed = mindcoinCashoutConfirmSchema.safeParse(body)
        if (!parsed.success) throw new RequestError(400, parsed.error.issues[0]?.message ?? 'Vérifiez les informations saisies.')
        await requireCurrentMember(client, user, settings, config)
        await verifyCashoutPassword(client, user, parsed.data.password)
        const { data, error } = await client.rpc('portal_mindcoin_cashout_confirm', signProof(config, 'mindcoin-cashout-confirm', user.id, {
          ticketId: parsed.data.ticketId,
          ticketCode: parsed.data.ticketCode,
        }))
        if (error) adminFailure(error, 'Unable to confirm mindcoin cashout')
        const receipt = mindcoinTicketSchema.safeParse(data)
        if (!receipt.success) {
          reportServiceError('Invalid mindcoin cashout receipt', receipt.error)
          throw new RequestError(503, 'Le reçu de décaissement reçu est invalide.')
        }
        return sendJson(res, 200, receipt.data)
      }

      if (action === 'admin-mindcoin-command') {
        const parsed = adminMindcoinCommandSchema.safeParse(body)
        if (!parsed.success) {
          throw new RequestError(400, parsed.error.issues[0]?.message ?? 'Vérifiez les informations saisies.')
        }
        const token = readAdminCookie(req)
        if (!token || !/^[a-f0-9]{64}$/.test(token)) {
          throw new RequestError(401, 'Session administrateur requise.')
        }
        const { kind, ...values } = parsed.data
        const { data, error } = await client.rpc('portal_admin_mindcoin_command', signProof(config, `admin-mindcoin-${kind}`, user.id, {
          ...values,
          sessionHash: hashSecret(token),
        }))
        if (error) {
          if (error.code === '42501') clearAdminCookie(res, config)
          adminFailure(error, `Unable to run admin mindcoin command ${kind}`)
        }
        return sendJson(res, 200, data ?? { message: 'La modification a été enregistrée.' })
      }

      if (action === 'kyc-submit') {
        if (!z.strictObject({}).safeParse(body).success) {
          throw new RequestError(400, 'La requête contient des données inattendues.')
        }
        await requireCurrentMember(client, user, settings, config)
        const { error } = await client.rpc('portal_kyc_submit', signProof(config, 'kyc-submit', user.id))
        if (error) {
          if (error.code === '22023') throw new RequestError(400, error.message)
          adminFailure(error, 'Unable to submit kyc')
        }
        return sendJson(res, 200, { message: 'Votre dossier de vérification a été envoyé.' })
      }

      if (action === 'admin-kyc-command') {
        const parsed = adminKycCommandSchema.safeParse(body)
        if (!parsed.success) {
          throw new RequestError(400, parsed.error.issues[0]?.message ?? 'Vérifiez les informations saisies.')
        }
        const token = readAdminCookie(req)
        if (!token || !/^[a-f0-9]{64}$/.test(token)) {
          throw new RequestError(401, 'Session administrateur requise.')
        }
        const { kind, ...values } = parsed.data
        const { data, error } = await client.rpc('portal_admin_kyc_command', signProof(config, `admin-${kind}`, user.id, {
          ...values,
          sessionHash: hashSecret(token),
        }))
        if (error) {
          if (error.code === '42501') clearAdminCookie(res, config)
          adminFailure(error, `Unable to run admin kyc command ${kind}`)
        }
        return sendJson(res, 200, data ?? { message: 'La modification a été enregistrée.' })
      }

      if (action === 'portal-entries-write') {
        const parsed = portalEntryCommandSchema.safeParse(body)
        if (!parsed.success) throw new RequestError(400, parsed.error.issues[0]?.message ?? 'Vérifiez les informations saisies.')
        await requireCurrentMember(client, user, settings, config)
        const { data, error } = await client.rpc('portal_entries_command', signProof(config, 'portal-entries-write', user.id, parsed.data))
        if (error) adminFailure(error, 'Unable to run portal entry command')
        return sendJson(res, 200, data ?? { message: 'La modification a été enregistrée.' })
      }

      if (action === 'workspace-write') {
        const parsed = workspaceCommandSchema.safeParse(body)
        if (!parsed.success) throw new RequestError(400, 'Vérifiez les informations saisies.')
        await requireCurrentMember(client, user, settings, config)
        const { kind, ...values } = parsed.data
        const { error } = await client.rpc('portal_workspace_command', signProof(config, kind, user.id, values))
        if (error) workspaceFailure(error, 'Unable to update workspace')
        return sendJson(res, 200, { message: 'La modification a été enregistrée.' })
      }

      if (action === 'save-write' || action === 'sci-di-write') {
        const portal = action === 'save-write' ? 'save' : 'sci-di'
        const label = portal === 'save' ? 'SAVE' : 'SCI-DI'
        const parsed = (portal === 'save' ? saveCommandSchema : sciDiCommandSchema).safeParse(body)
        if (!parsed.success) throw new RequestError(400, 'Vérifiez les informations saisies.')
        await requireCurrentMember(client, user, settings, config)
        const { kind, ...values } = parsed.data
        await requireLearningPermission(client, config, user, portal, kind.endsWith('-submission-create') ? 'learn' : 'manage')
        const rpc = portal === 'save' ? 'portal_save_command' : 'portal_scidi_command'
        const { error } = await client.rpc(rpc, signProof(config, kind, user.id, values))
        if (error) workspaceFailure(error, `Unable to update ${label}`)
        return sendJson(res, 200, { message: 'La modification a été enregistrée.' })
      }

      const member = await requireCurrentMember(client, user, settings, config)
      if (member.application) throw new RequestError(409, 'Votre candidature a déjà été déposée.')
      const { error } = await client.rpc('portal_submit_application', signProof(config, 'application', user.id))
      if (error?.code === '23505') throw new RequestError(409, 'Votre candidature a déjà été déposée.')
      if (error) {
        reportServiceError('Unable to submit application', error)
        throw new RequestError(503, 'Votre candidature n’a pas pu être enregistrée. Réessayez.')
      }
      return sendJson(res, 201, { message: 'Votre candidature a été enregistrée.' })
    } catch (error) {
      if (error instanceof RequestError) return sendJson(res, error.status, { error: error.message })
      reportServiceError('Unexpected server error', error)
      return sendJson(res, 500, { error: 'Une erreur est survenue. Veuillez réessayer.' })
    }
  }
}
