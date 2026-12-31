import {
  Award,
  BookOpen,
  FolderKanban,
  GitFork,
  Globe2,
  HelpCircle,
  LayoutDashboard,
  Megaphone,
  Network,
  Route,
  Settings,
  UserRound,
  Wallet,
} from 'lucide-react'

import { getPortal, isPortalSlug, type PortalSlug } from '@/data/portals'

export const memberViews = [
  { id: 'tableau-de-bord', label: 'Tableau de bord', icon: LayoutDashboard },
  { id: 'profil', label: 'Mon profil', icon: UserRound },
  { id: 'progression', label: 'PDHF & Ma progression', icon: Route },
  { id: 'reseau', label: 'Mon réseau', icon: Network },
  { id: 'genealogie', label: 'Généalogie du réseau', icon: GitFork },
  { id: 'badges', label: 'Mes badges & grades', icon: Award },
  { id: 'formations', label: 'Mes formations', icon: BookOpen },
  { id: 'projets', label: 'Mes projets', icon: FolderKanban },
  { id: 'ecosysteme', label: 'Portails de l’écosystème', icon: Globe2 },
  { id: 'communications', label: 'Communications', icon: Megaphone },
  { id: 'transactions', label: 'Mes transactions', icon: Wallet },
  { id: 'parametres', label: 'Paramètres', icon: Settings },
  { id: 'assistance', label: 'Assistance', icon: HelpCircle },
] as const

export type MemberViewId = (typeof memberViews)[number]['id']

const knownViews = new Set<string>(memberViews.map((view) => view.id))

export function readMemberView(): MemberViewId {
  const id = window.location.hash.replace(/^#/, '')
  if (id.startsWith('portail/')) return 'ecosysteme'
  return knownViews.has(id) ? (id as MemberViewId) : 'tableau-de-bord'
}

export type PortalRoute = { slug: PortalSlug; section: string }

export function readPortalRoute(): PortalRoute | null {
  const match = /^#portail\/([a-z-]+)(?:\/([a-z0-9-]+))?/.exec(window.location.hash)
  if (!match) return null
  const slug = match[1]
  if (!isPortalSlug(slug)) return null
  const portal = getPortal(slug)
  const section = portal.sections.some((item) => item.id === match[2])
    ? (match[2] as string)
    : portal.sections[0]!.id
  return { slug, section }
}
