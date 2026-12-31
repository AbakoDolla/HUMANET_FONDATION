import type { Member } from '@/lib/member-schema'
import type { NetworkSnapshot } from '@/lib/network-schema'
import type { Workspace, WorkspaceCommand } from '@/lib/workspace-schema'

export type Loadable<T> =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; data: T }

export type RunWorkspaceCommand = (command: WorkspaceCommand) => Promise<boolean>

export type MemberSnapshot = Member
export type NetworkLoadable = Loadable<NetworkSnapshot>
export type WorkspaceLoadable = Loadable<Workspace>

export const applicationStatusLabels = {
  soumise: 'Soumise',
  en_cours: 'En cours d’étude',
  acceptee: 'Acceptée',
  refusee: 'Non retenue',
} as const

export const gradeDescriptions = {
  candidat: 'Candidature en cours ou à déposer.',
  participant: 'Candidature acceptée au PDHF.',
  membre: 'Au moins trois étapes du PDHF validées.',
  ambassadeur: 'Au moins huit étapes du PDHF validées.',
} as const

export function formatLongDate(value: string) {
  const date = new Date(value.length === 10 ? `${value}T12:00:00Z` : value)
  return new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long', timeZone: 'UTC' }).format(date)
}

export function formatShortDate(value: string) {
  const date = new Date(value.length === 10 ? `${value}T12:00:00Z` : value)
  return new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeZone: 'UTC' }).format(date)
}

export function formatDateTime(value: string) {
  return new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
}

export function initials(firstName: string, lastName: string) {
  return `${firstName.charAt(0)}${lastName.charAt(0)}`.toUpperCase()
}
