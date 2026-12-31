import { z } from 'zod'

export const kycStatusSchema = z.enum(['non_depose', 'en_attente', 'valide', 'refuse'])
export type KycStatus = z.infer<typeof kycStatusSchema>

export const kycStatusLabels: Record<KycStatus, string> = {
  non_depose: 'Pièces non déposées',
  en_attente: 'En attente de vérification',
  valide: 'Identité vérifiée',
  refuse: 'Dossier refusé',
}

export const kycSnapshotSchema = z.object({
  status: kycStatusSchema,
  documentType: z.enum(['cni', 'passeport']).nullable(),
  documentUrl: z.string().nullable(),
  documentName: z.string().nullable(),
  selfieUrl: z.string().nullable(),
  selfieName: z.string().nullable(),
  profilePhotoUrl: z.string().nullable(),
  submittedAt: z.string().nullable(),
  reviewedAt: z.string().nullable(),
  reviewNote: z.string().nullable(),
  updatedAt: z.string().nullable(),
})

export type KycSnapshot = z.infer<typeof kycSnapshotSchema>

export const adminKycMemberSchema = z.object({
  userId: z.string(),
  humanetId: z.string(),
  firstName: z.string(),
  lastName: z.string(),
  email: z.string(),
  photoUrl: z.string().nullable(),
  kycStatus: kycStatusSchema,
  documentType: z.enum(['cni', 'passeport']).nullable(),
  documentUrl: z.string().nullable(),
  documentName: z.string().nullable(),
  selfieUrl: z.string().nullable(),
  selfieName: z.string().nullable(),
  submittedAt: z.string().nullable(),
  reviewedAt: z.string().nullable(),
  reviewerName: z.string().nullable(),
  reviewNote: z.string().nullable(),
})

export type AdminKycMember = z.infer<typeof adminKycMemberSchema>

export const adminKycSnapshotSchema = z.object({
  generatedAt: z.string(),
  members: z.array(adminKycMemberSchema),
})

export type AdminKycSnapshot = z.infer<typeof adminKycSnapshotSchema>

export const adminKycCommandSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('kyc-validate'), userId: z.string().min(1) }),
  z.strictObject({
    kind: z.literal('kyc-reject'),
    userId: z.string().min(1),
    note: z.string().trim().min(3, 'Indiquez un motif de refus (3 caractères minimum).').max(500, 'Le motif est trop long (500 caractères maximum).'),
  }),
])

export type AdminKycCommand = z.infer<typeof adminKycCommandSchema>
