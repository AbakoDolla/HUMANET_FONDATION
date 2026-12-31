import type { GenealogySnapshot } from '@/lib/genealogy-schema'

export type SaveRankCode = 'SAVER' | 'LBB.A' | 'LBS.A' | 'LBG.A'

export type SaveRankRule = {
  code: SaveRankCode
  name: string
  condition: string
  remuneration: string
  example: string
  next: string
}

export const saveRankRules: SaveRankRule[] = [
  {
    code: 'SAVER',
    name: 'Le Nouveau',
    condition: 'Nouveau participant inscrit : aucun filleul direct pour le moment.',
    remuneration: 'SAVE = n',
    example: 'À chaque inscription, le nouveau participant entre comme SAVER.',
    next: 'Parrainez au moins 1 personne directement pour devenir LBB.A.',
  },
  {
    code: 'LBB.A',
    name: 'LifeBank Bronze Ambassador',
    condition: 'Celui qui a déjà parrainé au moins 1 personne directement.',
    remuneration: 'LBB.A = 2 % (iC) × n',
    example: '30 $ par inscription sur une base iC = 1 500 $.',
    next: 'Pour devenir LBS.A, un de vos filleuls directs doit parrainer lui-même au moins 1 personne directement.',
  },
  {
    code: 'LBS.A',
    name: 'LifeBank Silver Ambassador',
    condition: 'Celui qui a déjà parrainé au moins 1 personne directement qui a également eu à parrainer 1 personne directement.',
    remuneration: 'LBS.A = 3 % (iC) × n',
    example: '45 $ par inscription sur une base iC = 1 500 $.',
    next: 'Pour devenir LBG.A, le filleul de votre filleul direct doit parrainer lui-même au moins 1 personne directement.',
  },
  {
    code: 'LBG.A',
    name: 'LifeBank Gold Ambassador',
    condition: 'Celui qui a déjà parrainé au moins 1 personne directement qui a déjà eu à parrainer 1 personne directement qui a également parrainé 1 personne directement.',
    remuneration: 'LBG.A = 5 % (iC) × n',
    example: '75 $ par inscription sur une base iC = 1 500 $.',
    next: 'Pour passer au niveau LB.A1 : SHADOW SAVER (n′) doit référer ou parrainer au moins 2 LBG.A.',
  },
]

export function saveRankFromDepth(depth: number): SaveRankCode {
  if (depth >= 3) return 'LBG.A'
  if (depth >= 2) return 'LBS.A'
  if (depth >= 1) return 'LBB.A'
  return 'SAVER'
}

export function saveRankRule(code: SaveRankCode): SaveRankRule {
  return saveRankRules.find((rule) => rule.code === code) ?? saveRankRules[0]
}

export type SaveRankInfo = {
  code: SaveRankCode
  /** Profondeur maximale de la chaîne de parrainage sous ce membre. */
  depth: number
  /** Nombre de filleuls directs. */
  direct: number
  /** Nombre de filleuls directs qui ont eux-mêmes atteint LBG.A. */
  directGold: number
}

export type SaveRankSummary = {
  me: SaveRankInfo
  byUser: Map<string, SaveRankInfo>
  byHumanetId: Map<string, SaveRankInfo>
}

/**
 * Calcule le niveau SAVE de chaque membre à partir de l'arbre de parrainage réel,
 * selon le document « Chemin de Travail au sein du PDHF » :
 * - SAVER  : nouveau inscrit, aucun filleul direct ;
 * - LBB.A  : au moins 1 filleul direct ;
 * - LBS.A  : un filleul direct qui a lui-même parrainé au moins 1 personne ;
 * - LBG.A  : une chaîne de 3 filleuls directs.
 */
export function computeSaveRanks(genealogy: GenealogySnapshot): SaveRankSummary {
  const children = new Map<string, string[]>()
  for (const member of genealogy.downline) {
    if (!member.sponsorUserId) continue
    const list = children.get(member.sponsorUserId) ?? []
    list.push(member.userId)
    children.set(member.sponsorUserId, list)
  }

  const depthCache = new Map<string, number>()
  const depthBelow = (id: string, visiting: Set<string> = new Set()): number => {
    const cached = depthCache.get(id)
    if (cached !== undefined) return cached
    if (visiting.has(id)) return 0
    visiting.add(id)
    let max = 0
    for (const child of children.get(id) ?? []) {
      max = Math.max(max, 1 + depthBelow(child, visiting))
    }
    visiting.delete(id)
    depthCache.set(id, max)
    return max
  }

  const infoFor = (id: string): SaveRankInfo => {
    const depth = depthBelow(id)
    const kids = children.get(id) ?? []
    return {
      code: saveRankFromDepth(depth),
      depth,
      direct: kids.length,
      directGold: kids.filter((kid) => saveRankFromDepth(depthBelow(kid)) === 'LBG.A').length,
    }
  }

  const me = infoFor(genealogy.profile.userId)
  const byUser = new Map<string, SaveRankInfo>()
  const byHumanetId = new Map<string, SaveRankInfo>([[genealogy.profile.humanetId, me]])
  for (const member of genealogy.downline) {
    const info = infoFor(member.userId)
    byUser.set(member.userId, info)
    byHumanetId.set(member.humanetId, info)
  }
  return { me, byUser, byHumanetId }
}
