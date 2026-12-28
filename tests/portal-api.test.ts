import { createHash, createHmac } from 'node:crypto'
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { createPortalHandler } from '../server/portal.ts'

const userId = '10000000-0000-4000-8000-000000000001'
const email = 'alex@example.test'
const password = 'un-mot-de-passe-test'
const secret = '01'.repeat(32)
const registration = {
  firstName: 'Alex',
  lastName: 'Exemple',
  birthDate: '1995-02-14',
  country: 'Sénégal',
  city: 'Dakar',
  phone: '+221 77 123 45 67',
  email,
  password,
  acceptedTerms: true,
  termsVersion: 'cgu-1',
  privacyVersion: 'privacy-1',
}

type TestService = {
  open: boolean
  autoConfirm: boolean
  confirmed: boolean
  signups: number
  challenge: string
  signupData: Record<string, unknown> | null
  application: { status: string; submitted_at: string } | null
  termsVersion: string
  workspaceReads: number
  workspaceWrites: Record<string, unknown>[]
  denyWorkspaceWrite: boolean
  networkReads: number
  denyNetworkRead: boolean
  canLearnSave: boolean
  canManageSave: boolean
  saveReads: number
  saveWrites: Record<string, unknown>[]
  denySaveWrite: boolean
  canLearnSciDi: boolean
  canManageSciDi: boolean
  sciDiReads: number
  sciDiWrites: Record<string, unknown>[]
  denySciDiWrite: boolean
}

let provider: Server
let app: Server
let providerUrl: string
let appUrl: string
let service: TestService
let env: Record<string, string>

async function listen(server: Server) {
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('Expected a TCP address')
  return `http://127.0.0.1:${address.port}`
}

function reply(res: ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { 'Content-Type': 'application/json' })
  res.end(JSON.stringify(body))
}

async function readBody(req: IncomingMessage) {
  const chunks: Buffer[] = []
  for await (const chunk of req) chunks.push(Buffer.from(chunk))
  return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}') as Record<string, unknown>
}

function authUser() {
  return {
    id: userId,
    aud: 'authenticated',
    role: 'authenticated',
    email,
    email_confirmed_at: service.confirmed ? '2026-01-01T10:00:00Z' : null,
    app_metadata: { provider: 'email', providers: ['email'] },
    user_metadata: {},
    created_at: '2026-01-01T10:00:00Z',
  }
}

function session() {
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url')
  const accessToken = `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({
    sub: userId,
    role: 'authenticated',
    exp: Math.floor(Date.now() / 1000) + 3600,
  })}.signature`
  return {
    access_token: accessToken,
    token_type: 'bearer',
    expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    refresh_token: 'refresh-token-test',
    user: authUser(),
  }
}

function authorized(req: IncomingMessage) {
  const token = req.headers.authorization?.replace(/^Bearer /, '')
  if (!token || token.split('.').length !== 3) return false
  try {
    const payload = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8')) as { sub?: string }
    return payload.sub === userId && service.confirmed
  } catch {
    return false
  }
}

async function providerHandler(req: IncomingMessage, res: ServerResponse) {
  const url = new URL(req.url ?? '/', providerUrl)
  if (url.pathname === '/rest/v1/rpc/portal_configuration') {
    const body = await readBody(req)
    const expectedProof = createHmac('sha256', Buffer.from(secret, 'hex'))
      .update('humanet-portal-configuration-v1').digest('hex')
    return reply(res, 200, [{
      is_open: service.open,
      server_key_valid: body.server_proof === expectedProof,
      terms_url: 'https://example.test/conditions',
      privacy_url: 'https://example.test/confidentialite',
      terms_version: service.termsVersion,
      privacy_version: 'privacy-1',
    }])
  }
  if (url.pathname === '/auth/v1/settings') {
    return reply(res, 200, { mailer_autoconfirm: service.autoConfirm, external: { email: true } })
  }
  if (url.pathname === '/auth/v1/signup') {
    const body = await readBody(req)
    const data = body.data as { registrationPayload?: string; registrationSignature?: string }
    const expected = createHmac('sha256', Buffer.from(secret, 'hex')).update(data.registrationPayload ?? '').digest('hex')
    if (data.registrationSignature !== expected) return reply(res, 400, { message: 'Invalid registration proof' })
    service.signups += 1
    service.signupData = body
    service.challenge = String(body.code_challenge)
    return reply(res, 200, authUser())
  }
  if (url.pathname === '/auth/v1/token') {
    const body = await readBody(req)
    if (url.searchParams.get('grant_type') === 'pkce') {
      const challenge = createHash('sha256').update(String(body.code_verifier)).digest('base64url')
      if (body.auth_code !== 'confirmation-code' || challenge !== service.challenge) {
        return reply(res, 400, { error: 'invalid_grant', error_description: 'Invalid confirmation' })
      }
      service.confirmed = true
      return reply(res, 200, session())
    }
    if (body.email !== email || body.password !== password || !service.confirmed) {
      return reply(res, 400, { error: 'invalid_grant', error_description: 'Invalid credentials' })
    }
    return reply(res, 200, session())
  }
  if (url.pathname === '/auth/v1/user') {
    return authorized(req) ? reply(res, 200, authUser()) : reply(res, 401, { message: 'Invalid token' })
  }
  if (url.pathname === '/auth/v1/logout') return reply(res, 200, {})
  if (url.pathname === '/rest/v1/member_profiles') {
    if (!authorized(req)) return reply(res, 401, { message: 'Invalid token' })
    return reply(res, 200, [{
      humanet_id: 'HUM-1234567890ABCDEF1234567890ABCDEF',
      first_name: 'Alex',
      last_name: 'Exemple',
      birth_date: '1995-02-14',
      country: 'Sénégal',
      city: 'Dakar',
      phone: '+221 77 123 45 67',
      terms_version: 'cgu-1',
      privacy_version: 'privacy-1',
    }])
  }
  if (url.pathname === '/rest/v1/pdhf_applications') {
    if (!authorized(req)) return reply(res, 401, { message: 'Invalid token' })
    return reply(res, 200, service.application ? [service.application] : [])
  }
  if (url.pathname === '/rest/v1/rpc/portal_submit_application') {
    if (!authorized(req)) return reply(res, 401, { message: 'Invalid token' })
    const body = await readBody(req)
    const payload = JSON.parse(String(body.proof_payload)) as { operation?: string; identity?: string }
    const expected = createHmac('sha256', Buffer.from(secret, 'hex')).update(String(body.proof_payload)).digest('hex')
    if (body.proof_signature !== expected || payload.identity !== userId || payload.operation !== 'application') {
      return reply(res, 403, { message: 'Invalid application proof' })
    }
    service.application = { status: 'soumise', submitted_at: '2026-01-02T10:00:00Z' }
    res.writeHead(201)
    return res.end()
  }
  if (url.pathname === '/rest/v1/rpc/portal_workspace_snapshot' || url.pathname === '/rest/v1/rpc/portal_workspace_command') {
    if (!authorized(req)) return reply(res, 401, { message: 'Invalid token' })
    const body = await readBody(req)
    const payload = JSON.parse(String(body.proof_payload)) as Record<string, unknown>
    const expected = createHmac('sha256', Buffer.from(secret, 'hex')).update(String(body.proof_payload)).digest('hex')
    if (body.proof_signature !== expected || payload.identity !== userId) {
      return reply(res, 403, { code: '42501', message: 'Invalid workspace proof' })
    }
    if (url.pathname.endsWith('portal_workspace_snapshot')) {
      if (payload.operation !== 'workspace-read') return reply(res, 403, { code: '42501', message: 'Invalid action' })
      service.workspaceReads += 1
      return reply(res, 200, {
        permissions: [], access: [], stages: [], projects: [], resources: [], announcements: [],
        applications: [], managedProjects: [],
      })
    }
    if (service.denyWorkspaceWrite) return reply(res, 403, { code: '42501', message: 'Permission denied' })
    service.workspaceWrites.push(payload)
    res.writeHead(204)
    return res.end()
  }
  if (url.pathname === '/rest/v1/rpc/portal_network_snapshot') {
    if (!authorized(req)) return reply(res, 401, { message: 'Invalid token' })
    const body = await readBody(req)
    const payload = JSON.parse(String(body.proof_payload)) as Record<string, unknown>
    const expected = createHmac('sha256', Buffer.from(secret, 'hex')).update(String(body.proof_payload)).digest('hex')
    if (body.proof_signature !== expected || payload.identity !== userId || payload.operation !== 'network-read') {
      return reply(res, 403, { code: '42501', message: 'Invalid network proof' })
    }
    if (service.denyNetworkRead) return reply(res, 403, { code: '42501', message: 'Permission denied' })
    service.networkReads += 1
    return reply(res, 200, {
      referralCode: 'HUM-1234567890ABCDEF1234567890ABCDEF',
      sponsor: { humanetId: 'HUM-00000000000000000000000000000000', firstName: 'Sara', lastName: 'Parrain' },
      generations: Array.from({ length: 9 }, (_, index) => ({ generation: index + 1, count: 0, members: [] })),
      total: 0,
      grade: 'candidat',
      badges: ['bienvenue'],
    })
  }
  if ([
    '/rest/v1/rpc/portal_save_permissions',
    '/rest/v1/rpc/portal_save_snapshot',
    '/rest/v1/rpc/portal_save_command',
    '/rest/v1/rpc/portal_scidi_permissions',
    '/rest/v1/rpc/portal_scidi_snapshot',
    '/rest/v1/rpc/portal_scidi_command',
  ].includes(url.pathname)) {
    if (!authorized(req)) return reply(res, 401, { message: 'Invalid token' })
    const body = await readBody(req)
    const payload = JSON.parse(String(body.proof_payload)) as Record<string, unknown>
    const expected = createHmac('sha256', Buffer.from(secret, 'hex')).update(String(body.proof_payload)).digest('hex')
    if (body.proof_signature !== expected || payload.identity !== userId) {
      return reply(res, 403, { code: '42501', message: 'Invalid learning proof' })
    }
    const isSave = url.pathname.includes('portal_save_')
    const portal = isSave ? 'save' : 'sci-di'
    if (url.pathname.endsWith('_permissions')) {
      if (payload.operation !== `${portal}-permissions`) return reply(res, 403, { code: '42501', message: 'Invalid action' })
      return reply(res, 200, {
        canLearn: isSave ? service.canLearnSave : service.canLearnSciDi,
        canManage: isSave ? service.canManageSave : service.canManageSciDi,
      })
    }
    if (url.pathname.endsWith('_snapshot')) {
      if (payload.operation !== `${portal}-read`) return reply(res, 403, { code: '42501', message: 'Invalid action' })
      if (isSave) service.saveReads += 1
      else service.sciDiReads += 1
      return reply(res, 200, { exercises: [], submissions: [], managedExercises: [], managedSubmissions: [] })
    }
    if (typeof payload.operation !== 'string' || !payload.operation.startsWith(`${portal}-`)) {
      return reply(res, 403, { code: '42501', message: 'Invalid action' })
    }
    if (isSave ? service.denySaveWrite : service.denySciDiWrite) {
      return reply(res, 403, { code: '42501', message: 'Permission denied' })
    }
    if (isSave) service.saveWrites.push(payload)
    else service.sciDiWrites.push(payload)
    res.writeHead(204)
    return res.end()
  }
  return reply(res, 404, { message: `Unexpected test route ${url.pathname}` })
}

function cookieHeader(response: Response) {
  return response.headers.getSetCookie().map((cookie) => cookie.split(';', 1)[0]).join('; ')
}

function post(action: string, body: unknown, cookie = '', origin = appUrl) {
  return fetch(`${appUrl}/api/portal?action=${action}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: origin, ...(cookie ? { Cookie: cookie } : {}) },
    body: JSON.stringify(body),
    redirect: 'manual',
  })
}

beforeEach(async () => {
  service = {
    open: true, autoConfirm: false, confirmed: false, signups: 0, challenge: '', signupData: null,
    application: null, termsVersion: 'cgu-1', workspaceReads: 0, workspaceWrites: [], denyWorkspaceWrite: false,
    networkReads: 0, denyNetworkRead: false,
    canLearnSave: false, canManageSave: false, saveReads: 0, saveWrites: [], denySaveWrite: false,
    canLearnSciDi: false, canManageSciDi: false, sciDiReads: 0, sciDiWrites: [], denySciDiWrite: false,
  }
  provider = createServer((req, res) => { void providerHandler(req, res) })
  providerUrl = await listen(provider)
  env = {
    NODE_ENV: 'test',
    PORTAL_ENABLED: 'true',
    PORTAL_READINESS_CONFIRMED: 'true',
    APP_URL: '',
    SUPABASE_URL: providerUrl,
    SUPABASE_ANON_KEY: 'sb_publishable_test',
    PORTAL_SIGNING_SECRET: secret,
  }
  const portal = createPortalHandler(env)
  const confirm = createPortalHandler(env, true)
  app = createServer((req, res) => {
    if (req.url?.startsWith('/api/confirm')) void confirm(req, res)
    else void portal(req, res)
  })
  appUrl = await listen(app)
  env.APP_URL = appUrl
})

afterEach(async () => {
  await Promise.all([
    new Promise<void>((resolve) => app.close(() => resolve())),
    new Promise<void>((resolve) => provider.close(() => resolve())),
  ])
})

describe('Member API', () => {
  it('does not contact authentication or collect registrations while closed', async () => {
    env.PORTAL_ENABLED = 'false'
    const config = await fetch(`${appUrl}/api/portal?action=config`)
    expect(await config.json()).toEqual({ available: false, reason: 'closed' })
    expect((await post('signup', registration)).status).toBe(503)
    expect(service.signups).toBe(0)
  })

  it('remains closed until operational readiness is explicitly confirmed', async () => {
    delete env.PORTAL_READINESS_CONFIRMED
    const config = await fetch(`${appUrl}/api/portal?action=config`)
    expect(await config.json()).toEqual({ available: false, reason: 'closed' })
    expect((await post('signup', registration)).status).toBe(503)
    expect(service.signups).toBe(0)
  })

  it('fails closed if email confirmation is not configured', async () => {
    service.autoConfirm = true
    const config = await fetch(`${appUrl}/api/portal?action=config`)
    expect(await config.json()).toEqual({ available: false, reason: 'unavailable' })
    expect((await post('signup', registration)).status).toBe(503)
    expect(service.signups).toBe(0)
  })

  it('fails closed when the server key does not match the database', async () => {
    env.PORTAL_SIGNING_SECRET = '02'.repeat(32)
    const config = await fetch(`${appUrl}/api/portal?action=config`)
    expect(await config.json()).toEqual({ available: false, reason: 'unavailable' })
    expect((await post('signup', registration)).status).toBe(503)
    expect(service.signups).toBe(0)
  })

  it('refuses a privileged service-role key', async () => {
    const payload = Buffer.from(JSON.stringify({ role: 'service_role' })).toString('base64url')
    env.SUPABASE_ANON_KEY = `header.${payload}.signature`
    const config = await fetch(`${appUrl}/api/portal?action=config`)
    expect(await config.json()).toEqual({ available: false, reason: 'unavailable' })
    expect((await post('signup', registration)).status).toBe(503)
    expect(service.signups).toBe(0)
  })

  it('accepts a legacy anon JWT key', async () => {
    const payload = Buffer.from(JSON.stringify({ role: 'anon' })).toString('base64url')
    env.SUPABASE_ANON_KEY = `header.${payload}.signature`
    const config = await fetch(`${appUrl}/api/portal?action=config`)
    expect(await config.json()).toMatchObject({ available: true })
  })

  it('signs in a confirmed member using an HttpOnly session cookie', async () => {
    service.confirmed = true
    const signin = await post('signin', { email, password })
    expect(signin.status).toBe(200)
    const cookie = cookieHeader(signin)
    expect(cookie).toContain('auth-token')
    expect(signin.headers.getSetCookie().every((value) => /HttpOnly/i.test(value) && /SameSite=Lax/i.test(value))).toBe(true)
    const member = await fetch(`${appUrl}/api/portal?action=member`, { headers: { Cookie: cookie } })
    expect(member.status).toBe(200)
  })

  it('marks production-origin session cookies Secure', async () => {
    service.confirmed = true
    env.APP_URL = 'https://portal.example.test'
    const signin = await post('signin', { email, password }, '', env.APP_URL)
    expect(signin.status).toBe(200)
    expect(signin.headers.getSetCookie().length).toBeGreaterThan(0)
    expect(signin.headers.getSetCookie().every((value) => /;\s*Secure/i.test(value))).toBe(true)
  })

  it('allows an existing session to sign out when the portal is closed', async () => {
    service.confirmed = true
    const signin = await post('signin', { email, password })
    const cookie = cookieHeader(signin)
    env.PORTAL_ENABLED = 'false'
    env.PORTAL_SIGNING_SECRET = ''
    const logout = await post('signout', {}, cookie)
    expect(logout.status).toBe(200)
    expect(logout.headers.getSetCookie().some((value) => /Max-Age=0/i.test(value))).toBe(true)
    expect((await post('signout', {}, cookie, 'https://attacker.example')).status).toBe(403)
  })

  it('registers, confirms by PKCE, authenticates and persists one owned application', async () => {
    expect((await post('signup', { ...registration, acceptedTerms: false })).status).toBe(400)
    expect((await post('signup', { ...registration, termsVersion: 'old' })).status).toBe(409)
    expect(service.signups).toBe(0)

    const signup = await post('signup', registration)
    expect(signup.status).toBe(201)
    expect(service.signups).toBe(1)
    const signedMetadata = service.signupData?.data as { registrationPayload: string }
    expect(JSON.parse(signedMetadata.registrationPayload)).toMatchObject({
      firstName: 'Alex', acceptedTerms: true, termsVersion: 'cgu-1', privacyVersion: 'privacy-1',
    })
    expect(service.signupData?.code_challenge_method).toBe('s256')
    const verifierCookie = cookieHeader(signup)
    expect(verifierCookie).toContain('code-verifier')
    expect(signup.headers.getSetCookie().every((cookie) => /HttpOnly/i.test(cookie))).toBe(true)
    expect((await post('signin', { email, password })).status).toBe(400)

    const confirmation = await fetch(`${appUrl}/api/confirm?code=confirmation-code`, {
      headers: { Cookie: verifierCookie },
      redirect: 'manual',
    })
    expect(confirmation.status).toBe(303)
    expect(confirmation.headers.get('location')).toBe('/espace-membre?confirmation=ok')
    const sessionCookie = cookieHeader(confirmation)
    expect(sessionCookie).toContain('auth-token')
    expect(confirmation.headers.getSetCookie().every((cookie) => /HttpOnly/i.test(cookie))).toBe(true)

    const member = await fetch(`${appUrl}/api/portal?action=member`, { headers: { Cookie: sessionCookie } })
    expect(member.status).toBe(200)
    expect(await member.json()).toMatchObject({
      email, profile: { firstName: 'Alex', humanetId: expect.stringMatching(/^HUM-/) }, application: null,
    })

    expect((await post('application', {}, sessionCookie, 'https://attacker.example')).status).toBe(403)
    expect((await post('application', { user_id: 'other', status: 'acceptee' }, sessionCookie)).status).toBe(400)
    expect((await post('application', {})).status).toBe(401)
    expect((await post('application', {}, sessionCookie)).status).toBe(201)
    expect((await post('application', {}, sessionCookie)).status).toBe(409)
    const after = await fetch(`${appUrl}/api/portal?action=member`, { headers: { Cookie: sessionCookie } })
    expect(await after.json()).toMatchObject({ application: { status: 'soumise' } })
    expect((await post('signout', {}, sessionCookie)).status).toBe(200)
  })

  it('protects workspace reads and writes with session, consent, origin and validated commands', async () => {
    const project = { kind: 'project-create', title: 'Projet', category: '', description: 'Description', objectives: '' }
    expect((await fetch(`${appUrl}/api/portal?action=workspace`)).status).toBe(401)
    expect((await post('workspace-write', project)).status).toBe(401)
    service.confirmed = true
    const cookie = cookieHeader(await post('signin', { email, password }))
    const workspace = await fetch(`${appUrl}/api/portal?action=workspace`, { headers: { Cookie: cookie } })
    expect(workspace.status).toBe(200)
    expect(await workspace.json()).toMatchObject({ projects: [], applications: [], permissions: [] })
    expect(service.workspaceReads).toBe(1)
    expect((await post('workspace-write', project, cookie, 'https://attacker.example')).status).toBe(403)
    expect((await post('workspace-write', { ...project, owner: 'other' }, cookie)).status).toBe(400)
    expect((await post('workspace-write', { kind: 'access-change', userId, portal: 'lifebank', granted: true }, cookie)).status).toBe(400)
    expect((await post('workspace-write', { kind: 'stage-change', userId, stage: 12, validated: true }, cookie)).status).toBe(400)
    expect(service.workspaceWrites).toHaveLength(0)
    expect((await post('workspace-write', project, cookie)).status).toBe(200)
    expect(service.workspaceWrites[0]).toMatchObject({ operation: 'project-create', identity: userId, title: 'Projet' })
    service.denyWorkspaceWrite = true
    expect((await post('workspace-write', project, cookie)).status).toBe(403)
    service.termsVersion = 'old'
    expect((await fetch(`${appUrl}/api/portal?action=workspace`, { headers: { Cookie: cookie } })).status).toBe(409)
    expect((await post('workspace-write', project, cookie)).status).toBe(409)
    expect(service.workspaceWrites).toHaveLength(1)
    env.PORTAL_ENABLED = 'false'
    expect((await fetch(`${appUrl}/api/portal?action=workspace`, { headers: { Cookie: cookie } })).status).toBe(503)
    expect((await post('workspace-write', project, cookie)).status).toBe(503)
  })

  it('returns the signed network snapshot only to a confirmed member with current consent', async () => {
    const getNetwork = (cookie = '') => fetch(`${appUrl}/api/portal?action=network`, {
      headers: cookie ? { Cookie: cookie } : undefined,
    })
    expect((await getNetwork()).status).toBe(401)
    expect((await post('network', {})).status).toBe(405)
    service.confirmed = true
    const cookie = cookieHeader(await post('signin', { email, password }))

    const response = await getNetwork(cookie)
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({
      referralCode: 'HUM-1234567890ABCDEF1234567890ABCDEF',
      sponsor: { humanetId: 'HUM-00000000000000000000000000000000', firstName: 'Sara', lastName: 'Parrain' },
      generations: Array.from({ length: 9 }, (_, index) => ({ generation: index + 1, count: 0, members: [] })),
      total: 0,
      grade: 'candidat',
      badges: ['bienvenue'],
    })
    expect(service.networkReads).toBe(1)

    service.denyNetworkRead = true
    expect((await getNetwork(cookie)).status).toBe(403)
    service.denyNetworkRead = false
    service.termsVersion = 'old'
    expect((await getNetwork(cookie)).status).toBe(409)
    service.termsVersion = 'cgu-1'
    service.open = false
    expect((await getNetwork(cookie)).status).toBe(503)
    service.open = true
    service.confirmed = false
    expect((await getNetwork(cookie)).status).toBe(401)
    env.PORTAL_ENABLED = 'false'
    expect((await getNetwork(cookie)).status).toBe(503)
  })

  it('enforces SAVE permissions, validation, origin, consent and closed states before signed database calls', async () => {
    const answer = { kind: 'save-submission-create', exerciseId: userId, answer: 'Ma réponse' }
    const publication = {
      kind: 'save-exercise-publish', exerciseType: 'test', title: 'Test', instructions: 'Consigne',
    }
    const evaluation = { kind: 'save-evaluation-create', submissionId: userId, feedback: 'Appréciation' }
    expect((await fetch(`${appUrl}/api/portal?action=save`)).status).toBe(401)
    expect((await post('save-write', answer)).status).toBe(401)
    service.confirmed = true
    const cookie = cookieHeader(await post('signin', { email, password }))

    expect((await fetch(`${appUrl}/api/portal?action=save`, { headers: { Cookie: cookie } })).status).toBe(403)
    expect((await post('save-write', answer, cookie)).status).toBe(403)
    expect((await post('save-write', publication, cookie)).status).toBe(403)
    expect(service.saveReads).toBe(0)
    expect(service.saveWrites).toEqual([])

    service.canLearnSave = true
    const snapshot = await fetch(`${appUrl}/api/portal?action=save`, { headers: { Cookie: cookie } })
    expect(snapshot.status).toBe(200)
    expect(await snapshot.json()).toEqual({ exercises: [], submissions: [], managedExercises: [], managedSubmissions: [] })
    expect((await post('save-write', answer, cookie, 'https://attacker.example')).status).toBe(403)
    expect((await post('save-write', { ...answer, ownerId: userId }, cookie)).status).toBe(400)
    expect((await post('save-write', { ...answer, answer: ' \n ' }, cookie)).status).toBe(400)
    expect((await post('save-write', { ...publication, exerciseType: 'quiz' }, cookie)).status).toBe(400)
    expect((await post('save-write', evaluation, cookie)).status).toBe(403)
    expect((await post('save-write', answer, cookie)).status).toBe(200)
    expect(service.saveWrites[0]).toMatchObject({
      operation: 'save-submission-create', identity: userId, exerciseId: userId, answer: 'Ma réponse',
    })

    service.canLearnSave = false
    service.canManageSave = true
    expect((await post('save-write', answer, cookie)).status).toBe(403)
    expect((await post('save-write', publication, cookie)).status).toBe(200)
    expect((await post('save-write', evaluation, cookie)).status).toBe(200)
    expect(service.saveWrites.map((entry) => entry.operation)).toEqual([
      'save-submission-create', 'save-exercise-publish', 'save-evaluation-create',
    ])
    service.denySaveWrite = true
    expect((await post('save-write', publication, cookie)).status).toBe(403)
    service.termsVersion = 'old'
    expect((await fetch(`${appUrl}/api/portal?action=save`, { headers: { Cookie: cookie } })).status).toBe(409)
    expect((await post('save-write', publication, cookie)).status).toBe(409)
    service.termsVersion = 'cgu-1'
    service.open = false
    expect((await fetch(`${appUrl}/api/portal?action=save`, { headers: { Cookie: cookie } })).status).toBe(503)
    expect((await post('save-write', publication, cookie)).status).toBe(503)
    service.open = true
    service.confirmed = false
    expect((await fetch(`${appUrl}/api/portal?action=save`, { headers: { Cookie: cookie } })).status).toBe(401)
    expect((await post('save-write', publication, cookie)).status).toBe(401)
    service.confirmed = true
    env.PORTAL_READINESS_CONFIRMED = 'false'
    expect((await fetch(`${appUrl}/api/portal?action=save`, { headers: { Cookie: cookie } })).status).toBe(503)
    expect((await post('save-write', publication, cookie)).status).toBe(503)
    env.PORTAL_READINESS_CONFIRMED = 'true'
    env.PORTAL_ENABLED = 'false'
    expect((await fetch(`${appUrl}/api/portal?action=save`, { headers: { Cookie: cookie } })).status).toBe(503)
    expect((await post('save-write', publication, cookie)).status).toBe(503)
    expect(service.saveWrites).toHaveLength(3)
  })

  it('enforces SCI-DI permissions, validation, origin, consent and closed states before signed database calls', async () => {
    const answer = { kind: 'sci-di-submission-create', exerciseId: userId, answer: 'Ma réponse' }
    const publication = { kind: 'sci-di-exercise-publish', title: 'Exercice', instructions: 'Consigne' }
    const withdrawal = { kind: 'sci-di-exercise-withdraw', exerciseId: userId }
    const evaluation = { kind: 'sci-di-evaluation-create', submissionId: userId, feedback: 'Appréciation' }
    const getSciDi = (cookie = '') => fetch(`${appUrl}/api/portal?action=sci-di`, { headers: { Cookie: cookie } })
    expect((await getSciDi()).status).toBe(401)
    expect((await post('sci-di-write', answer)).status).toBe(401)
    expect((await post('sci-di', {})).status).toBe(405)
    expect((await fetch(`${appUrl}/api/portal?action=sci-di-write`)).status).toBe(405)
    service.confirmed = true
    service.canLearnSave = true
    const cookie = cookieHeader(await post('signin', { email, password }))

    expect((await getSciDi(cookie)).status).toBe(403)
    expect((await post('sci-di-write', answer, cookie)).status).toBe(403)
    expect((await post('sci-di-write', publication, cookie)).status).toBe(403)
    expect(service.sciDiReads).toBe(0)
    expect(service.sciDiWrites).toEqual([])

    service.canLearnSciDi = true
    const snapshot = await getSciDi(cookie)
    expect(snapshot.status).toBe(200)
    expect(await snapshot.json()).toEqual({ exercises: [], submissions: [], managedExercises: [], managedSubmissions: [] })
    expect((await post('sci-di-write', answer, cookie, 'https://attacker.example')).status).toBe(403)
    expect((await post('sci-di-write', { ...answer, ownerId: userId }, cookie)).status).toBe(400)
    expect((await post('sci-di-write', { ...answer, answer: ' \n ' }, cookie)).status).toBe(400)
    expect((await post('sci-di-write', { ...publication, exerciseType: 'test' }, cookie)).status).toBe(400)
    expect((await post('sci-di-write', { ...evaluation, credit: 100 }, cookie)).status).toBe(400)
    expect((await post('sci-di-write', { ...answer, kind: 'save-submission-create' }, cookie)).status).toBe(400)
    expect((await post('save-write', answer, cookie)).status).toBe(400)
    expect((await post('sci-di-write', evaluation, cookie)).status).toBe(403)
    expect((await post('sci-di-write', answer, cookie)).status).toBe(200)
    expect(service.sciDiWrites[0]).toMatchObject({
      operation: 'sci-di-submission-create', identity: userId, exerciseId: userId, answer: 'Ma réponse',
    })

    service.canLearnSciDi = false
    service.canManageSciDi = true
    expect((await post('sci-di-write', answer, cookie)).status).toBe(403)
    expect((await post('sci-di-write', publication, cookie)).status).toBe(200)
    expect((await post('sci-di-write', withdrawal, cookie)).status).toBe(200)
    expect((await post('sci-di-write', evaluation, cookie)).status).toBe(200)
    expect(service.sciDiWrites.map((entry) => entry.operation)).toEqual([
      'sci-di-submission-create', 'sci-di-exercise-publish', 'sci-di-exercise-withdraw', 'sci-di-evaluation-create',
    ])
    service.denySciDiWrite = true
    expect((await post('sci-di-write', publication, cookie)).status).toBe(403)
    service.termsVersion = 'old'
    expect((await getSciDi(cookie)).status).toBe(409)
    expect((await post('sci-di-write', publication, cookie)).status).toBe(409)
    service.termsVersion = 'cgu-1'
    service.open = false
    expect((await getSciDi(cookie)).status).toBe(503)
    expect((await post('sci-di-write', publication, cookie)).status).toBe(503)
    service.open = true
    service.confirmed = false
    expect((await getSciDi(cookie)).status).toBe(401)
    expect((await post('sci-di-write', publication, cookie)).status).toBe(401)
    service.confirmed = true
    env.PORTAL_READINESS_CONFIRMED = 'false'
    expect((await getSciDi(cookie)).status).toBe(503)
    expect((await post('sci-di-write', publication, cookie)).status).toBe(503)
    env.PORTAL_READINESS_CONFIRMED = 'true'
    env.PORTAL_ENABLED = 'false'
    expect((await getSciDi(cookie)).status).toBe(503)
    expect((await post('sci-di-write', publication, cookie)).status).toBe(503)
    expect(service.sciDiWrites).toHaveLength(4)
  })
})
