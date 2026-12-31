import { z } from 'zod'

import {
  memberSchema,
  publicConfigurationSchema,
  type Member,
  type ProfileUpdate,
  type PublicConfiguration,
  type Registration,
} from '@/lib/member-schema'
import { genealogySnapshotSchema, type GenealogySnapshot } from '@/lib/genealogy-schema'
import {
  lmsAssetSchema,
  lmsMemberCommandSchema,
  lmsMemberSnapshotSchema,
  lmsQuizResultSchema,
  type LmsAsset,
  type LmsMemberCommand,
  type LmsMemberSnapshot,
  type LmsQuizResult,
} from '@/lib/lms-schema'
import { kycSnapshotSchema, type KycSnapshot } from '@/lib/kyc-schema'
import { networkSnapshotSchema, type NetworkSnapshot } from '@/lib/network-schema'
import {
  portalEntriesSnapshotSchema,
  portalEntryCommandSchema,
  type PortalEntriesSnapshot,
  type PortalEntryCommand,
} from '@/lib/portal-entries-schema'
import {
  mindcoinCashoutConfirmSchema,
  mindcoinCashoutTicketSchema,
  mindcoinSnapshotSchema,
  mindcoinTicketSchema,
  type MindcoinCashoutConfirmInput,
  type MindcoinCashoutTicketInput,
  type MindcoinSnapshot,
  type MindcoinTicket,
} from '@/lib/mindcoin-schema'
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

export async function updateProfile(input: ProfileUpdate): Promise<Member> {
  const parsed = memberSchema.safeParse(await request('profile', 'POST', input))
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

export async function getGenealogy(): Promise<GenealogySnapshot> {
  const parsed = genealogySnapshotSchema.safeParse(await request('genealogy', 'GET'))
  if (!parsed.success) throw new PortalError(0, 'Les informations généalogiques reçues sont invalides.')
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

export async function getLmsMember(): Promise<LmsMemberSnapshot> {
  const parsed = lmsMemberSnapshotSchema.safeParse(await request('lms-member', 'GET'))
  if (!parsed.success) throw new PortalError(0, 'Les informations de formation reçues sont invalides.')
  return parsed.data
}

export async function updateLmsMember(command: LmsMemberCommand): Promise<LmsQuizResult | null> {
  const parsed = lmsMemberCommandSchema.safeParse(command)
  if (!parsed.success) {
    throw new PortalError(400, parsed.error.issues[0]?.message ?? 'Vérifiez les informations saisies.')
  }
  const result = await request('lms-member-command', 'POST', parsed.data)
  if (parsed.data.kind === 'lms-quiz-submit') {
    const quiz = lmsQuizResultSchema.safeParse(result)
    if (!quiz.success) throw new PortalError(0, 'Le résultat de l’évaluation reçu est invalide.')
    return quiz.data
  }
  return null
}

export async function getPortalEntries(): Promise<PortalEntriesSnapshot> {
  const parsed = portalEntriesSnapshotSchema.safeParse(await request('portal-entries', 'GET'))
  if (!parsed.success) throw new PortalError(0, 'Les informations de vos documents reçues sont invalides.')
  return parsed.data
}

export async function updatePortalEntries(command: PortalEntryCommand) {
  const parsed = portalEntryCommandSchema.safeParse(command)
  if (!parsed.success) {
    throw new PortalError(400, parsed.error.issues[0]?.message ?? 'Vérifiez les informations saisies.')
  }
  await request('portal-entries-write', 'POST', parsed.data)
}

export async function getKyc(): Promise<KycSnapshot> {
  const parsed = kycSnapshotSchema.safeParse(await request('kyc', 'GET'))
  if (!parsed.success) throw new PortalError(0, 'Les informations de vérification reçues sont invalides.')
  return parsed.data
}

export async function submitKyc() {
  await request('kyc-submit', 'POST', {})
}

export function uploadKycFile(input: {
  kind: 'document' | 'selfie' | 'profile-photo'
  file: File
  documentType?: 'cni' | 'passeport'
}): Promise<{ message: string }> {
  return new Promise((resolvePromise, reject) => {
    const xhr = new XMLHttpRequest()
    const failing = () => {
      let message = 'L’envoi du fichier a échoué.'
      try {
        const body = JSON.parse(xhr.responseText) as unknown
        const parsed = z.object({ error: z.string() }).safeParse(body)
        if (parsed.success) message = parsed.data.error
      } catch {
        // Réponse non JSON : le message par défaut est conservé.
      }
      reject(new PortalError(xhr.status || 0, message))
    }
    xhr.open('POST', '/api/portal?action=kyc-upload')
    xhr.withCredentials = true
    xhr.setRequestHeader('Content-Type', input.file.type || 'application/octet-stream')
    xhr.setRequestHeader('X-Kyc-Kind', input.kind)
    if (input.documentType) xhr.setRequestHeader('X-Kyc-Document-Type', input.documentType)
    xhr.setRequestHeader('X-Kyc-Filename', encodeURIComponent(input.file.name))
    xhr.onerror = () => reject(new PortalError(0, 'Impossible de joindre le service. Vérifiez votre connexion.'))
    xhr.onload = () => {
      if (xhr.status < 200 || xhr.status >= 300) {
        failing()
        return
      }
      try {
        const parsed = z.object({ message: z.string() }).safeParse(JSON.parse(xhr.responseText) as unknown)
        resolvePromise(parsed.success ? parsed.data : { message: 'Fichier enregistré.' })
      } catch {
        reject(new PortalError(0, 'La réponse du service est invalide.'))
      }
    }
    xhr.send(input.file)
  })
}

export async function getMindcoin(): Promise<MindcoinSnapshot> {
  const parsed = mindcoinSnapshotSchema.safeParse(await request('mindcoin', 'GET'))
  if (!parsed.success) throw new PortalError(0, 'Les informations MindCoin reçues sont invalides.')
  return parsed.data
}

export async function requestMindcoinTicket(input: MindcoinCashoutTicketInput): Promise<MindcoinTicket> {
  const parsed = mindcoinCashoutTicketSchema.safeParse(input)
  if (!parsed.success) {
    throw new PortalError(400, parsed.error.issues[0]?.message ?? 'Vérifiez les informations saisies.')
  }
  const result = await request('mindcoin-cashout-ticket', 'POST', parsed.data)
  const ticket = mindcoinTicketSchema.safeParse(result)
  if (!ticket.success) throw new PortalError(0, 'Le ticket reçu est invalide.')
  return ticket.data
}

export async function confirmMindcoinCashout(input: MindcoinCashoutConfirmInput): Promise<MindcoinTicket> {
  const parsed = mindcoinCashoutConfirmSchema.safeParse(input)
  if (!parsed.success) {
    throw new PortalError(400, parsed.error.issues[0]?.message ?? 'Vérifiez les informations saisies.')
  }
  const result = await request('mindcoin-cashout-confirm', 'POST', parsed.data)
  const receipt = mindcoinTicketSchema.safeParse(result)
  if (!receipt.success) throw new PortalError(0, 'Le reçu reçu est invalide.')
  return receipt.data
}

export function uploadLmsAsset(input: {
  file: File
  kind: 'video' | 'pdf' | 'image'
  durationSeconds?: number
  onProgress?: (percent: number) => void
  signal?: AbortSignal
}): Promise<LmsAsset> {
  return new Promise((resolvePromise, reject) => {
    const xhr = new XMLHttpRequest()
    const failing = () => {
      let message = 'L’envoi du fichier a échoué.'
      try {
        const body = JSON.parse(xhr.responseText) as unknown
        const parsed = z.object({ error: z.string() }).safeParse(body)
        if (parsed.success) message = parsed.data.error
      } catch {
        // Réponse non JSON : le message par défaut est conservé.
      }
      reject(new PortalError(xhr.status || 0, message))
    }
    xhr.open('POST', '/api/portal?action=lms-upload')
    xhr.withCredentials = true
    xhr.setRequestHeader('Content-Type', input.file.type || 'application/octet-stream')
    xhr.setRequestHeader('X-Lms-Kind', input.kind)
    xhr.setRequestHeader('X-Lms-Filename', encodeURIComponent(input.file.name))
    xhr.setRequestHeader('X-Lms-Duration', String(Math.max(0, Math.round(input.durationSeconds ?? 0))))
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        input.onProgress?.(Math.min(100, Math.round((event.loaded / event.total) * 100)))
      }
    }
    xhr.onerror = () => reject(new PortalError(0, 'Impossible de joindre le service. Vérifiez votre connexion.'))
    xhr.onabort = () => reject(new PortalError(0, 'Envoi annulé.'))
    xhr.onload = () => {
      if (xhr.status < 200 || xhr.status >= 300) {
        failing()
        return
      }
      try {
        const parsed = z.object({ asset: lmsAssetSchema }).safeParse(JSON.parse(xhr.responseText) as unknown)
        if (!parsed.success) throw new Error('invalid')
        resolvePromise(parsed.data.asset)
      } catch {
        reject(new PortalError(0, 'La réponse du service de stockage est invalide.'))
      }
    }
    const abort = () => xhr.abort()
    if (input.signal?.aborted) {
      reject(new PortalError(0, 'Envoi annulé.'))
      return
    }
    input.signal?.addEventListener('abort', abort, { once: true })
    xhr.onloadend = () => input.signal?.removeEventListener('abort', abort)
    xhr.send(input.file)
  })
}
