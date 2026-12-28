import { createHmac, randomBytes } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'

import {
  createServerClient,
  parseCookieHeader,
  serializeCookieHeader,
} from '@supabase/ssr'
import type { User } from '@supabase/supabase-js'
import { z } from 'zod'

import {
  emailOnlySchema,
  memberSchema,
  registrationSchema,
  resetPasswordSchema,
  signInSchema,
  type PublicConfiguration,
} from '../src/lib/member-schema.ts'
import { networkSnapshotSchema } from '../src/lib/network-schema.ts'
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
  terms_version: z.string(),
  privacy_version: z.string(),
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

async function readJson(req: Request) {
  const contentType = req.headers['content-type']?.split(';', 1)[0].trim().toLowerCase()
  if (contentType !== 'application/json') {
    throw new RequestError(415, 'La requête doit être envoyée au format JSON.')
  }

  const limit = 16 * 1024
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

async function readMember(client: ReturnType<typeof makeClient>, user: User, settings: OpenConfiguration) {
  const profileResult = await client.from('member_profiles')
    .select('humanet_id,first_name,last_name,birth_date,country,city,phone,terms_version,privacy_version')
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
    },
    application: application.data && {
      status: application.data.status,
      submittedAt: application.data.submitted_at,
    },
  })
}

async function requireCurrentMember(client: ReturnType<typeof makeClient>, user: User, settings: OpenConfiguration) {
  const member = await readMember(client, user, settings)
  if (member.requiresUpdatedConsent) {
    throw new RequestError(409, 'Acceptez les conditions en vigueur avant de poursuivre.')
  }
  return member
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
  return async function portalHandler(req: Request, res: ServerResponse) {
    res.setHeader('Cache-Control', 'private, no-store, max-age=0')
    res.setHeader('Vary', 'Cookie')
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader('X-Content-Type-Options', 'nosniff')

    try {
      const action = confirmation ? 'confirm' : new URL(req.url ?? '/', 'http://localhost').searchParams.get('action')
      const method = req.method ?? 'GET'
      const expectedMethod = ['config', 'member', 'workspace', 'network', 'save', 'sci-di', 'confirm'].includes(action ?? '') ? 'GET' : 'POST'
      if (method !== expectedMethod) throw new RequestError(405, 'Méthode non autorisée.')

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
      const client = makeClient(req, res, config)
      const settings = await getAvailability(client, config)
      if (action === 'config') return sendJson(res, 200, settings)
      if (!settings.available) {
        if (action === 'confirm') return redirect(res, '/connexion?confirmation=indisponible')
        throw new RequestError(503, 'Le service membre est momentanément indisponible.')
      }

      if (action === 'confirm') {
        const code = new URL(req.url ?? '/', config.appUrl).searchParams.get('code')
        if (!code || !/^[a-zA-Z0-9._-]{1,2048}$/.test(code)) {
          return redirect(res, '/connexion?confirmation=erreur')
        }
        const { data, error } = await client.auth.exchangeCodeForSession(code)
        if (error || !data.user?.email_confirmed_at) {
          if (error) reportServiceError('Email confirmation failed', error)
          return redirect(res, '/connexion?confirmation=erreur')
        }
        const flow = new URL(req.url ?? '/', config.appUrl).searchParams.get('flow')
        if (flow === 'recovery') return redirect(res, '/connexion?recuperation=ok')
        return redirect(res, '/espace-membre?confirmation=ok')
      }

      if (action === 'member') {
        const user = await requireUser(client)
        return sendJson(res, 200, await readMember(client, user, settings))
      }

      if (action === 'workspace') {
        const user = await requireUser(client)
        await requireCurrentMember(client, user, settings)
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
        await requireCurrentMember(client, user, settings)
        const { data, error } = await client.rpc('portal_network_snapshot', signProof(config, 'network-read', user.id))
        if (error) workspaceFailure(error, 'Unable to read network')
        const network = networkSnapshotSchema.safeParse(data)
        if (!network.success) {
          reportServiceError('Invalid network information', network.error)
          throw new RequestError(503, 'Votre réseau est momentanément indisponible.')
        }
        return sendJson(res, 200, network.data)
      }

      if (action === 'save' || action === 'sci-di') {
        const label = action === 'save' ? 'SAVE' : 'SCI-DI'
        const user = await requireUser(client)
        await requireCurrentMember(client, user, settings)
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

      if (![
        'signup', 'signin', 'forgot-password', 'resend-confirmation', 'reset-password',
        'application', 'consent', 'workspace-write', 'save-write', 'sci-di-write',
      ].includes(action ?? '')) {
        throw new RequestError(404, 'Service introuvable.')
      }
      requireSameOrigin(req, config)
      const body = await readJson(req)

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

      if (action === 'workspace-write') {
        const parsed = workspaceCommandSchema.safeParse(body)
        if (!parsed.success) throw new RequestError(400, 'Vérifiez les informations saisies.')
        await requireCurrentMember(client, user, settings)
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
        await requireCurrentMember(client, user, settings)
        const { kind, ...values } = parsed.data
        await requireLearningPermission(client, config, user, portal, kind.endsWith('-submission-create') ? 'learn' : 'manage')
        const rpc = portal === 'save' ? 'portal_save_command' : 'portal_scidi_command'
        const { error } = await client.rpc(rpc, signProof(config, kind, user.id, values))
        if (error) workspaceFailure(error, `Unable to update ${label}`)
        return sendJson(res, 200, { message: 'La modification a été enregistrée.' })
      }

      const member = await requireCurrentMember(client, user, settings)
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
