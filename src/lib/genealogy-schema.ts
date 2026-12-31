import { z } from 'zod'

const timestamp = z.string()
const nullableTimestamp = z.string().nullable()
const accountStatus = z.enum(['active', 'suspended'])

const genealogyPersonSchema = z.object({
  userId: z.string(),
  humanetId: z.string(),
  firstName: z.string(),
  lastName: z.string(),
  photoUrl: z.string().nullable(),
  joinedAt: timestamp,
  accountStatus,
})

export const genealogyAncestorSchema = genealogyPersonSchema.extend({
  positionLevel: z.number().int().min(1),
  isRoot: z.boolean(),
  relation: z.string(),
})

export const genealogyDownlineSchema = genealogyPersonSchema.extend({
  sponsorUserId: z.string().nullable(),
  depth: z.number().int().min(1),
  positionLevel: z.number().int().min(1),
})

export const genealogySnapshotSchema = z.object({
  generatedAt: timestamp,
  profile: z.object({
    userId: z.string(),
    humanetId: z.string(),
    firstName: z.string(),
    lastName: z.string(),
    photoUrl: z.string().nullable(),
    email: z.string(),
    joinedAt: timestamp,
    accountStatus,
    positionLevel: z.number().int().min(1),
    isRoot: z.boolean(),
  }),
  sponsor: genealogyAncestorSchema.nullable(),
  ancestors: z.array(genealogyAncestorSchema),
  downline: z.array(genealogyDownlineSchema),
  directCount: z.number().int().nonnegative(),
  indirectCount: z.number().int().nonnegative(),
  totalDownline: z.number().int().nonnegative(),
})

export type GenealogySnapshot = z.infer<typeof genealogySnapshotSchema>
export type GenealogyAncestor = z.infer<typeof genealogyAncestorSchema>
export type GenealogyDownline = z.infer<typeof genealogyDownlineSchema>

const adminNetworkMemberSchema = z.object({
  userId: z.string(),
  humanetId: z.string(),
  firstName: z.string(),
  lastName: z.string(),
  photoUrl: z.string().nullable(),
  joinedAt: timestamp,
  networkJoinedAt: timestamp,
  verifiedAt: nullableTimestamp,
  accountStatus,
  relationStatus: z.enum(['active', 'revoked']),
  sponsorUserId: z.string().nullable(),
})

const adminNetworkHistorySchema = z.object({
  id: z.union([z.number(), z.string()]),
  memberId: z.string(),
  memberName: z.string(),
  memberHumanetId: z.string(),
  previousSponsorId: z.string().nullable(),
  previousSponsorName: z.string().nullable(),
  newSponsorId: z.string().nullable(),
  newSponsorName: z.string().nullable(),
  action: z.enum(['created', 'corrected']),
  changedById: z.string().nullable(),
  changedByName: z.string().nullable(),
  reason: z.string().nullable(),
  createdAt: timestamp,
})

export const adminNetworkSnapshotSchema = z.object({
  generatedAt: timestamp,
  canManage: z.boolean(),
  members: z.array(adminNetworkMemberSchema),
  history: z.array(adminNetworkHistorySchema),
})

export type AdminNetworkSnapshot = z.infer<typeof adminNetworkSnapshotSchema>
export type AdminNetworkMember = z.infer<typeof adminNetworkMemberSchema>
export type AdminNetworkHistoryEntry = z.infer<typeof adminNetworkHistorySchema>

export function positionLabel(level: number, isRoot = false) {
  return isRoot ? `Niveau ${level} · Racine de la branche` : `Niveau ${level}`
}

export function accountStatusLabel(status: 'active' | 'suspended') {
  return status === 'active' ? 'Actif' : 'Suspendu'
}
