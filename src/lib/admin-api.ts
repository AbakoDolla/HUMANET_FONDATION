import { z } from 'zod'

import {
  adminCommandSchema,
  adminSessionSchema,
  adminSnapshotSchema,
  type AdminCommand,
  type AdminSession,
  type AdminSnapshot,
} from '@/lib/admin-schema'
import { adminNetworkSnapshotSchema, type AdminNetworkSnapshot } from '@/lib/genealogy-schema'
import {
  lmsAdminCommandSchema,
  lmsAdminSnapshotSchema,
  type LmsAdminCommand,
  type LmsAdminSnapshot,
} from '@/lib/lms-schema'
import {
  adminMindcoinCommandSchema,
  adminMindcoinSnapshotSchema,
  type AdminMindcoinCommand,
  type AdminMindcoinSnapshot,
} from '@/lib/mindcoin-schema'
import { adminKycCommandSchema, type AdminKycCommand } from '@/lib/kyc-schema'
import { PortalError } from '@/lib/portal-api'

async function adminRequest(action: string, method: 'GET' | 'POST', body?: unknown) {
  let response: Response
  try {
    response = await fetch(`/api/portal?action=${encodeURIComponent(action)}`, {
      method,
      credentials: 'same-origin',
      headers: method === 'POST' ? { 'Content-Type': 'application/json' } : undefined,
      ...(method === 'POST' ? { body: JSON.stringify(body ?? {}) } : {}),
      cache: 'no-store',
    })
  } catch {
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

export async function openAdminSession(): Promise<AdminSession> {
  const parsed = adminSessionSchema.safeParse(await adminRequest('admin-session', 'POST', {}))
  if (!parsed.success) throw new PortalError(0, 'La réponse du service administrateur est invalide.')
  return parsed.data
}

export async function closeAdminSession() {
  try {
    await adminRequest('admin-signout', 'POST', {})
  } catch (error) {
    if (!(error instanceof PortalError && error.status === 401)) throw error
  }
}

export async function getAdminSnapshot(): Promise<AdminSnapshot> {
  const parsed = adminSnapshotSchema.safeParse(await adminRequest('admin-snapshot', 'GET'))
  if (!parsed.success) throw new PortalError(0, 'Les informations administratives reçues sont invalides.')
  return parsed.data
}

export async function getAdminNetwork(): Promise<AdminNetworkSnapshot> {
  const parsed = adminNetworkSnapshotSchema.safeParse(await adminRequest('admin-network', 'GET'))
  if (!parsed.success) throw new PortalError(0, 'Les informations réseau reçues sont invalides.')
  return parsed.data
}

export async function getLmsAdmin(): Promise<LmsAdminSnapshot> {
  const parsed = lmsAdminSnapshotSchema.safeParse(await adminRequest('lms-admin', 'GET'))
  if (!parsed.success) throw new PortalError(0, 'Les informations de formation reçues sont invalides.')
  return parsed.data
}

export async function runLmsAdminCommand(command: LmsAdminCommand) {
  const parsed = lmsAdminCommandSchema.safeParse(command)
  if (!parsed.success) {
    throw new PortalError(400, parsed.error.issues[0]?.message ?? 'Vérifiez les informations saisies.')
  }
  await adminRequest('lms-admin-command', 'POST', parsed.data)
}

export async function getAdminMindcoin(): Promise<AdminMindcoinSnapshot> {
  const parsed = adminMindcoinSnapshotSchema.safeParse(await adminRequest('admin-mindcoin', 'GET'))
  if (!parsed.success) throw new PortalError(0, 'Les informations MindCoin reçues sont invalides.')
  return parsed.data
}

export async function runAdminMindcoinCommand(command: AdminMindcoinCommand) {
  const parsed = adminMindcoinCommandSchema.safeParse(command)
  if (!parsed.success) {
    throw new PortalError(400, parsed.error.issues[0]?.message ?? 'Vérifiez les informations saisies.')
  }
  await adminRequest('admin-mindcoin-command', 'POST', parsed.data)
}

export async function runAdminKycCommand(command: AdminKycCommand) {
  const parsed = adminKycCommandSchema.safeParse(command)
  if (!parsed.success) {
    throw new PortalError(400, parsed.error.issues[0]?.message ?? 'Vérifiez les informations saisies.')
  }
  await adminRequest('admin-kyc-command', 'POST', parsed.data)
}

export function uploadAdminProfilePhoto(userId: string, file: File): Promise<{ message: string }> {
  return new Promise((resolvePromise, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', '/api/portal?action=kyc-upload')
    xhr.withCredentials = true
    xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream')
    xhr.setRequestHeader('X-Kyc-Kind', 'profile-photo')
    xhr.setRequestHeader('X-Admin-Target-User', userId)
    xhr.setRequestHeader('X-Kyc-Filename', encodeURIComponent(file.name))
    xhr.onerror = () => reject(new PortalError(0, 'Impossible de joindre le service. Vérifiez votre connexion.'))
    xhr.onload = () => {
      let body: unknown = null
      try { body = JSON.parse(xhr.responseText) as unknown } catch { body = null }
      if (xhr.status < 200 || xhr.status >= 300) {
        const parsed = z.object({ error: z.string() }).safeParse(body)
        reject(new PortalError(xhr.status || 0, parsed.success ? parsed.data.error : 'La photo de profil n’a pas pu être envoyée.'))
        return
      }
      const parsed = z.object({ message: z.string() }).safeParse(body)
      resolvePromise(parsed.success ? parsed.data : { message: 'Photo de profil enregistrée.' })
    }
    xhr.send(file)
  })
}

export async function runAdminCommand(command: AdminCommand) {
  const parsed = adminCommandSchema.safeParse(command)
  if (!parsed.success) {
    throw new PortalError(400, parsed.error.issues[0]?.message ?? 'Vérifiez les informations saisies.')
  }
  await adminRequest('admin-command', 'POST', parsed.data)
}
