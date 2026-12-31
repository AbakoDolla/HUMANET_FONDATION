import { z } from 'zod'

const shortText = (label: string, min: number, max: number) =>
  z.string()
    .trim()
    .min(min, `${label} est requis.`)
    .max(max, `${label} est trop long.`)
    .refine((value) => [...value].every((character) => {
      const code = character.charCodeAt(0)
      return code >= 32 && code !== 127
    }), `${label} contient des caractères non autorisés.`)

const birthDate = z.string().refine((value) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(`${value}T00:00:00.000Z`)
  return !Number.isNaN(date.getTime())
    && date.toISOString().slice(0, 10) === value
    && value >= '1900-01-01'
    && value <= new Date().toISOString().slice(0, 10)
}, 'Indiquez une date de naissance valide, qui ne soit pas dans le futur.')

const phone = z.string().trim().refine((value) => {
  const digits = value.replace(/\D/g, '')
  return value.length <= 25 && /^\+?[0-9 ()-]+$/.test(value) && digits.length >= 7 && digits.length <= 15
}, 'Indiquez un numéro de téléphone valide, avec son indicatif si nécessaire.')

const email = z.email('Indiquez une adresse électronique valide.').max(254).transform((value) => value.trim().toLowerCase())
const password = z.string()
  .refine((value) => [...value].length >= 12, 'Le mot de passe doit comporter au moins 12 caractères.')
  .refine((value) => new TextEncoder().encode(value).length <= 72, 'Le mot de passe ne doit pas dépasser 72 octets.')
export const sponsorCodeSchema = z.preprocess(
  (value) => {
    if (typeof value === 'string') return value.trim().toUpperCase()
    return value === null || value === undefined ? '' : value
  },
  z.union([
    z.literal(''),
    z.string().regex(/^HUM-[A-F0-9]{32}$/, 'Le code de parrainage est invalide.'),
  ]).optional().default(''),
).transform((value) => value || null)

const sponsorCode = sponsorCodeSchema

export const registrationSchema = z.strictObject({
  firstName: shortText('Le prénom', 1, 80),
  lastName: shortText('Le nom', 1, 80),
  birthDate,
  country: shortText('Le pays', 2, 100),
  city: shortText('La ville', 1, 100),
  phone,
  email,
  password,
  sponsorCode,
  acceptedTerms: z.literal(true, { error: 'Vous devez accepter les conditions et la politique de confidentialité.' }),
  termsVersion: z.string().min(1).max(80),
  privacyVersion: z.string().min(1).max(80),
})

export const emailOnlySchema = z.strictObject({ email })

export const profileUpdateSchema = z.strictObject({
  firstName: shortText('Le prénom', 1, 80),
  lastName: shortText('Le nom', 1, 80),
  birthDate,
  country: shortText('Le pays', 2, 100),
  city: shortText('La ville', 1, 100),
  phone,
})

export type ProfileUpdate = z.infer<typeof profileUpdateSchema>

export const resetPasswordSchema = z.strictObject({ password })

export const signInSchema = z.strictObject({
  email,
  password: z.string().min(1, 'Indiquez votre mot de passe.').max(72),
})

export type Registration = z.infer<typeof registrationSchema>

export function sponsorCodeError(value: string): string {
  const parsed = sponsorCodeSchema.safeParse(value)
  return parsed.success ? '' : (parsed.error.issues[0]?.message ?? 'Le code de parrainage est invalide.')
}

export const publicConfigurationSchema = z.discriminatedUnion('available', [
  z.object({
    available: z.literal(false),
    reason: z.enum(['closed', 'unavailable']),
  }),
  z.object({
    available: z.literal(true),
    termsUrl: z.url(),
    privacyUrl: z.url(),
    termsVersion: z.string().min(1),
    privacyVersion: z.string().min(1),
  }),
])

export type PublicConfiguration = z.infer<typeof publicConfigurationSchema>

export const memberSchema = z.object({
  email: z.email(),
  requiresUpdatedConsent: z.boolean(),
  profile: z.object({
    humanetId: z.string(),
    firstName: z.string(),
    lastName: z.string(),
    birthDate: z.string(),
    country: z.string(),
    city: z.string(),
    phone: z.string(),
    photoUrl: z.string().nullable().default(null),
  }),
  application: z.object({
    status: z.enum(['soumise', 'en_cours', 'acceptee', 'refusee']),
    submittedAt: z.string(),
  }).nullable(),
})

export type Member = z.infer<typeof memberSchema>
