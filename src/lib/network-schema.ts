import { z } from 'zod'

export const networkMemberSchema = z.object({
  humanetId: z.string(),
  firstName: z.string(),
  lastName: z.string(),
  photoUrl: z.string().nullable(),
})

export const networkSnapshotSchema = z.object({
  referralCode: z.string(),
  photoUrl: z.string().nullable(),
  sponsor: networkMemberSchema.nullable(),
  generations: z.array(z.object({
    generation: z.number().int().min(1).max(9),
    count: z.number().int().nonnegative(),
    members: z.array(networkMemberSchema),
  })).length(9),
  total: z.number().int().nonnegative(),
  grade: z.enum(['candidat', 'participant', 'membre', 'ambassadeur']),
  badges: z.array(z.string()),
})

export type NetworkSnapshot = z.infer<typeof networkSnapshotSchema>
