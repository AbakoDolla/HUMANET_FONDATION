import { z } from 'zod'

import {
  memberSchema,
  publicConfigurationSchema,
  type Member,
  type PublicConfiguration,
  type Registration,
} from '@/lib/member-schema'
import { networkSnapshotSchema, type NetworkSnapshot } from '@/lib/network-schema'
import {
  saveWorkspaceSchema,
  sciDiWorkspaceSchema,
  workspaceSchema,
  type LearningCommand,
  type LearningPortal,
  type SaveCommand,
  type SaveWorkspace,
  type Workspace,
  type WorkspaceCommand,
} from '@/lib/workspace-schema'

export class PortalError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

async function request(action: string, method: 'GET' | 'POST', body?: unknown, signal?: AbortSignal) {
  let response: Response
  try {
    response = await fetch(`/api/portal?action=${encodeURIComponent(action)}`, {
      method,
      credentials: 'same-origin',
      headers: method === 'POST' ? { 'Content-Type': 'application/json' } : undefined,
      body: method === 'POST' ? JSON.stringify(body) : undefined,
      cache: 'no-store',
      signal,
    })
  } catch (error) {
    if (signal?.aborted) throw error
    throw new PortalError(0, 'Impossible de joindre le service. Vérifiez votre connexion et réessayez.')
  }

  let result: unknown
  try {
    result = await response.json()
  } catch {
    throw new PortalError(response.status, 'Le service a renvoyé une réponse invalide. Réessayez plus tard.')
  }
  if (!response.ok) {
    const parsed = z.object({ error: z.string() }).safeParse(result)
    throw new PortalError(response.status, parsed.success ? parsed.data.error : 'Le service est momentanément indisponible.')
  }
  return result
}

export async function getPortalConfiguration(signal?: AbortSignal): Promise<PublicConfiguration> {
  const parsed = publicConfigurationSchema.safeParse(await request('config', 'GET', undefined, signal))
  if (!parsed.success) throw new PortalError(0, 'La configuration du service est invalide.')
  return parsed.data
}

export async function getMember(): Promise<Member> {
  const parsed = memberSchema.safeParse(await request('member', 'GET'))
  if (!parsed.success) throw new PortalError(0, 'Les informations reçues sont invalides.')
  return parsed.data
}

export async function signUp(input: Registration) {
  await request('signup', 'POST', input)
}

export async function signIn(email: string, password: string) {
  await request('signin', 'POST', { email, password })
}

export async function signOut() {
  await request('signout', 'POST', {})
}

export async function requestPasswordReset(email: string) {
  await request('forgot-password', 'POST', { email })
}

export async function resetPassword(password: string) {
  await request('reset-password', 'POST', { password })
}

export async function resendConfirmation(email: string) {
  await request('resend-confirmation', 'POST', { email })
}

export async function getNetwork(): Promise<NetworkSnapshot> {
  const parsed = networkSnapshotSchema.safeParse(await request('network', 'GET'))
  if (!parsed.success) throw new PortalError(0, 'Les informations du réseau reçues sont invalides.')
  return parsed.data
}

export async function submitApplication() {
  await request('application', 'POST', {})
}

export async function acceptCurrentTerms(termsVersion: string, privacyVersion: string) {
  await request('consent', 'POST', { acceptedTerms: true, termsVersion, privacyVersion })
}

export async function getWorkspace(): Promise<Workspace> {
  const parsed = workspaceSchema.safeParse(await request('workspace', 'GET'))
  if (!parsed.success) throw new PortalError(0, 'Les informations reçues sont invalides.')
  return parsed.data
}

export async function updateWorkspace(command: WorkspaceCommand) {
  await request('workspace-write', 'POST', command)
}

export async function getSaveWorkspace(): Promise<SaveWorkspace> {
  return getLearningWorkspace('save')
}

export async function getLearningWorkspace(portal: LearningPortal): Promise<SaveWorkspace> {
  const parsed = (portal === 'save' ? saveWorkspaceSchema : sciDiWorkspaceSchema)
    .safeParse(await request(portal, 'GET'))
  if (!parsed.success) throw new PortalError(0, `Les informations ${portal === 'save' ? 'SAVE' : 'SCI-DI'} reçues sont invalides.`)
  return parsed.data
}

export async function updateSaveWorkspace(command: SaveCommand) {
  await updateLearningWorkspace(command)
}

export async function updateLearningWorkspace(command: LearningCommand) {
  const action = command.kind.startsWith('save-') ? 'save-write' : 'sci-di-write'
  await request(action, 'POST', command)
}
