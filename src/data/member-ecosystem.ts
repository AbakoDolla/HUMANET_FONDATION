import { entities } from '@/data/entities'
import { isPortalSlug, type PortalSlug } from '@/data/portals'
import type { Workspace } from '@/lib/workspace-schema'

export type EcosystemAccess = 'open' | 'restricted' | 'preparing'

export type EcosystemEntry = {
  slug: string
  name: string
  fullName: string
  description: string
  mission: string
  logo: string | null
  access: EcosystemAccess
  portalSlug: PortalSlug | null
  statusNote: string
}

const order = [
  'save',
  'lifebank',
  'copro-ai',
  'aw-plus',
  'sci-di',
  'idr',
  'frt',
  'h-trade',
  'htel',
]

const shortNames: Record<string, string> = {
  'copro-ai': 'COPRO-HI',
  'h-trade': 'H-TRADE',
  lifebank: 'LifeBank',
  'aw-plus': 'AW+',
}

const gatedPortal: Record<string, 'save' | 'sci-di' | 'copro-ai'> = {
  save: 'save',
  'sci-di': 'sci-di',
  'copro-ai': 'copro-ai',
}

export function buildEcosystem(workspace: Workspace | null): EcosystemEntry[] {
  const access = workspace?.access ?? []
  const list: EcosystemEntry[] = entities
    .filter((entity) => order.includes(entity.slug))
    .sort((a, b) => order.indexOf(a.slug) - order.indexOf(b.slug))
    .map((entity) => {
      const portalSlug = isPortalSlug(entity.slug) ? entity.slug : null
      const gated = gatedPortal[entity.slug]
      let status: EcosystemAccess = 'preparing'
      let statusNote = 'Portail en préparation. Aucun accès n’est encore ouvert.'
      if (portalSlug) {
        if (gated) {
          status = access.includes(gated) ? 'open' : 'restricted'
          statusNote = access.includes(gated)
            ? 'Accès autorisé par un responsable.'
            : 'Portail accessible. Les contenus métier sont verrouillés tant qu’un responsable ne les a pas attribués.'
        } else {
          status = 'open'
          statusNote = 'Espace membre accessible avec votre compte HUMANET.'
        }
      }
      return {
        slug: entity.slug,
        name: shortNames[entity.slug] ?? entity.name,
        fullName: entity.fullName,
        description: entity.description,
        mission: entity.position,
        logo: entity.logo,
        access: status,
        portalSlug,
        statusNote,
      }
    })

  list.push({
    slug: 'mindcoin',
    name: 'MindCoin',
    fullName: 'MINDCOIN (iC)',
    description: 'Unité mentionnée dans le projet d’écosystème.',
    mission: 'Reliée à LIFEBANK dans le projet.',
    logo: null,
    access: 'preparing',
    portalSlug: null,
    statusNote: 'Nature juridique et conditions d’utilisation à valider. Portail non disponible.',
  })

  return list
}

export const accessLabels: Record<EcosystemAccess, string> = {
  open: 'Accès ouvert',
  restricted: 'Contenus verrouillés',
  preparing: 'En préparation',
}
