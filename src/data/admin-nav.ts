import {
  Activity,
  ArrowLeftRight,
  BarChart3,
  BookOpen,
  Bot,
  Coins,
  FileText,
  FolderKanban,
  Globe2,
  GraduationCap,
  LayoutDashboard,
  Lock,
  Network,
  ScrollText,
  Settings,
  ShieldCheck,
  UserCog,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react'

import type { AdminPermission } from '@/lib/admin-schema'

export type AdminViewId =
  | 'tableau-de-bord'
  | 'analytics'
  | 'activite'
  | 'membres'
  | 'candidatures'
  | 'pdhf'
  | 'reseau'
  | 'ecosysteme'
  | 'formations'
  | 'projets'
  | 'finances'
  | 'mindcoin'
  | 'transactions'
  | 'commissions'
  | 'humanet-ai'
  | 'rapports'
  | 'securite'
  | 'administrateurs'
  | 'parametres'
  | 'journaux'

export type AdminNavItem = {
  id: AdminViewId
  label: string
  icon: LucideIcon
  permission: AdminPermission
}

export type AdminNavGroup = {
  title: string
  items: AdminNavItem[]
}

export const adminNavGroups: AdminNavGroup[] = [
  {
    title: 'Overview',
    items: [
      { id: 'tableau-de-bord', label: 'Tableau de bord', icon: LayoutDashboard, permission: 'dashboard.view' },
      { id: 'analytics', label: 'Analytics', icon: BarChart3, permission: 'dashboard.view' },
      { id: 'activite', label: 'Activité récente', icon: Activity, permission: 'dashboard.view' },
    ],
  },
  {
    title: 'Operations',
    items: [
      { id: 'membres', label: 'Membres', icon: Users, permission: 'members.view' },
      { id: 'candidatures', label: 'Candidatures', icon: FileText, permission: 'applications.view' },
      { id: 'pdhf', label: 'PDHF', icon: GraduationCap, permission: 'pdhf.view' },
      { id: 'reseau', label: 'Réseau', icon: Network, permission: 'network.view' },
      { id: 'ecosysteme', label: 'Écosystème', icon: Globe2, permission: 'ecosystem.view' },
      { id: 'formations', label: 'Formations', icon: BookOpen, permission: 'formations.view' },
      { id: 'projets', label: 'Projets', icon: FolderKanban, permission: 'projects.view' },
    ],
  },
  {
    title: 'Financial Control',
    items: [
      { id: 'finances', label: 'Finances', icon: Wallet, permission: 'finance.view' },
      { id: 'mindcoin', label: 'MindCoin (iC)', icon: Coins, permission: 'finance.view' },
      { id: 'transactions', label: 'Transactions', icon: ArrowLeftRight, permission: 'finance.view' },
      { id: 'commissions', label: 'Commissions', icon: Coins, permission: 'finance.view' },
    ],
  },
  {
    title: 'Intelligence',
    items: [
      { id: 'humanet-ai', label: 'HUMANET AI', icon: Bot, permission: 'ai.view' },
      { id: 'rapports', label: 'Rapports', icon: BarChart3, permission: 'reports.view' },
    ],
  },
  {
    title: 'Security & System',
    items: [
      { id: 'securite', label: 'Sécurité', icon: ShieldCheck, permission: 'security.view' },
      { id: 'administrateurs', label: 'Administrateurs', icon: UserCog, permission: 'admins.view' },
      { id: 'parametres', label: 'Paramètres', icon: Settings, permission: 'settings.view' },
      { id: 'journaux', label: 'Journaux d’audit', icon: ScrollText, permission: 'audit.view' },
    ],
  },
]

export const adminNavItems = adminNavGroups.flatMap((group) => group.items)

export const adminViewLabels = Object.fromEntries(
  adminNavItems.map((item) => [item.id, item.label]),
) as Record<AdminViewId, string>

// Vue financière indépendante : jamais accessible sans la permission finance.view.
export const adminViewPermissions = Object.fromEntries(
  adminNavItems.map((item) => [item.id, item.permission]),
) as Record<AdminViewId, AdminPermission>

export const adminLockIcon = Lock

const knownViews = new Set<string>(adminNavItems.map((item) => item.id))

export function readAdminView(): AdminViewId {
  const id = window.location.hash.replace(/^#/, '')
  return knownViews.has(id) ? (id as AdminViewId) : 'tableau-de-bord'
}

export function isAdminViewId(value: string): value is AdminViewId {
  return knownViews.has(value)
}
