import { z } from 'zod'

export const mindcoinTiers = ['classique', 'bronze', 'silver', 'gold'] as const
export type MindcoinTier = (typeof mindcoinTiers)[number]

export const mindcoinDirections = ['achat', 'commission'] as const
export type MindcoinDirection = (typeof mindcoinDirections)[number]

export const mindcoinTierLabels: Record<MindcoinTier, string> = {
  classique: 'MindCoin Classique',
  bronze: 'MindCoin Bronze',
  silver: 'MindCoin Silver',
  gold: 'MindCoin Gold',
}

export const mindcoinTierUnits: Record<Exclude<MindcoinTier, 'classique'>, number> = {
  bronze: 500,
  silver: 1500,
  gold: 2500,
}

export const mindcoinTierNotes: Record<MindcoinTier, string> = {
  classique: '1 iC = 1 $ = 1 h. Montant libre : par exemple 24 iC pour 24 $ pendant 24 h.',
  bronze: '500 iC = 500 $ = 500 h.',
  silver: '1 500 iC = 1 500 $ = 1 500 h.',
  gold: '2 500 iC = 2 500 $ = 2 500 h.',
}

export const mindcoinDirectionLabels: Record<MindcoinDirection, string> = {
  achat: 'Paiement LIFEBANK',
  commission: 'Commission LIFEBANK',
}

export const mindcoinLotStatusLabels = {
  actif: 'Actif',
  epuise: 'Épuisé par le temps',
  utilise: 'Décaissé',
} as const

export const mindcoinTicketStatusLabels = {
  ticket_emis: 'Ticket émis',
  receipt_emis: 'Reçu émis',
  expire: 'Expiré',
} as const

const timestamp = z.string()
const nullableTimestamp = z.string().nullable()
const number = z.number().nonnegative()

export const mindcoinPointSchema = z.object({
  label: z.string(),
  city: z.string(),
  country: z.string(),
  address: z.string(),
  contact: z.string(),
  hours: z.string().nullable(),
})
export type MindcoinPoint = z.infer<typeof mindcoinPointSchema>

export const mindcoinLotSchema = z.object({
  id: z.string(),
  direction: z.enum(mindcoinDirections),
  tier: z.enum(mindcoinTiers),
  units: number,
  remainingUnits: number,
  durationHours: number,
  serviceLabel: z.string(),
  reference: z.string(),
  startsAt: timestamp,
  expiresAt: timestamp,
  status: z.enum(['actif', 'epuise', 'utilise']),
})
export type MindcoinLot = z.infer<typeof mindcoinLotSchema>

export const mindcoinTicketSchema = z.object({
  id: z.string(),
  ticketCode: z.string(),
  amountUnits: number,
  amountUsd: number,
  status: z.enum(['ticket_emis', 'receipt_emis', 'expire']),
  issuedAt: timestamp,
  expiresAt: timestamp,
  confirmedAt: nullableTimestamp,
  receiptCode: z.string().nullable(),
  point: mindcoinPointSchema.nullable(),
})
export type MindcoinTicket = z.infer<typeof mindcoinTicketSchema>

export const mindcoinSnapshotSchema = z.object({
  generatedAt: timestamp,
  grossUnits: number,
  grossUsd: number,
  purchaseUnits: number,
  commissionUnits: number,
  availableUnits: number,
  availableUsd: number,
  lots: z.array(mindcoinLotSchema),
  activeTicket: mindcoinTicketSchema.nullable(),
  tickets: z.array(mindcoinTicketSchema),
})
export type MindcoinSnapshot = z.infer<typeof mindcoinSnapshotSchema>

export const mindcoinCashoutTicketSchema = z.strictObject({
  password: z.string().min(1, 'Indiquez votre mot de passe pour confirmer.').max(200),
})

export const mindcoinCashoutConfirmSchema = z.strictObject({
  ticketId: z.string().min(1),
  ticketCode: z.string().trim().min(4, 'Indiquez le code du ticket.').max(24),
  password: z.string().min(1, 'Indiquez votre mot de passe pour confirmer.').max(200),
})

export type MindcoinCashoutTicketInput = z.infer<typeof mindcoinCashoutTicketSchema>
export type MindcoinCashoutConfirmInput = z.infer<typeof mindcoinCashoutConfirmSchema>

/* ---------- Administration ---------- */

export const adminMindcoinMemberSchema = z.object({
  userId: z.string(),
  humanetId: z.string(),
  firstName: z.string(),
  lastName: z.string(),
  email: z.string(),
})

export const adminMindcoinLotSchema = mindcoinLotSchema.extend({
  userId: z.string(),
  createdAt: timestamp,
})

export const adminMindcoinPointSchema = mindcoinPointSchema.extend({
  id: z.string(),
  active: z.boolean(),
  updatedAt: timestamp,
})

export const adminMindcoinTicketSchema = z.object({
  id: z.string(),
  userId: z.string(),
  ticketCode: z.string(),
  amountUnits: number,
  amountUsd: number,
  status: z.enum(['ticket_emis', 'receipt_emis', 'expire']),
  issuedAt: timestamp,
  expiresAt: timestamp,
  confirmedAt: nullableTimestamp,
  receiptCode: z.string().nullable(),
  pointLabel: z.string().nullable(),
})

export const adminMindcoinSnapshotSchema = z.object({
  generatedAt: timestamp,
  canManage: z.boolean(),
  members: z.array(adminMindcoinMemberSchema),
  lots: z.array(adminMindcoinLotSchema),
  points: z.array(adminMindcoinPointSchema),
  tickets: z.array(adminMindcoinTicketSchema),
})
export type AdminMindcoinSnapshot = z.infer<typeof adminMindcoinSnapshotSchema>

const cleanText = (min: number, max: number, message: string) => z.string().trim().min(min, message).max(max, message)
  .refine((value) => [...value].every((character) => {
    const code = character.charCodeAt(0)
    return code >= 32 && code !== 127
  }), 'Le texte contient des caractères non autorisés.')

const units = z.number().positive('Le montant doit être positif.').max(1_000_000, 'Le montant est trop élevé.')
  .refine((value) => Math.round(value * 100) === value * 100, 'Deux décimales au maximum.')

export const adminMindcoinCommandSchema = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('mindcoin-issue'),
    memberId: z.string().uuid('Sélectionnez un membre.'),
    direction: z.enum(mindcoinDirections),
    tier: z.enum(mindcoinTiers),
    units,
    serviceLabel: cleanText(1, 160, 'Le libellé du service est requis.'),
    reference: cleanText(1, 80, 'La référence est requise.'),
  }).superRefine((value, context) => {
    if (value.direction === 'commission' && value.tier !== 'classique') {
      context.addIssue({ code: 'custom', path: ['tier'], message: 'Une commission utilise uniquement MindCoin Classique.' })
    }
    if (value.tier !== 'classique' && value.units !== mindcoinTierUnits[value.tier]) {
      context.addIssue({ code: 'custom', path: ['units'], message: `Le palier ${mindcoinTierLabels[value.tier]} exige exactement ${mindcoinTierUnits[value.tier]} iC.` })
    }
  }),
  z.strictObject({
    kind: z.literal('frt-point-save'),
    id: z.string().uuid().optional(),
    label: cleanText(1, 120, 'Le nom du point de retrait est requis.'),
    city: cleanText(1, 80, 'La ville est requise.'),
    country: cleanText(1, 80, 'Le pays est requis.'),
    address: cleanText(1, 300, 'L’adresse est requise.'),
    contact: cleanText(1, 160, 'Le contact est requis.'),
    hours: cleanText(0, 120, 'Les horaires sont trop longs.').optional(),
  }),
  z.strictObject({
    kind: z.literal('frt-point-toggle'),
    id: z.string().uuid(),
    active: z.boolean(),
  }),
])

export type AdminMindcoinCommand = z.infer<typeof adminMindcoinCommandSchema>
