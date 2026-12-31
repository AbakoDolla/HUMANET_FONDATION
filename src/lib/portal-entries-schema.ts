import { z } from 'zod'

const uuid = z.uuid()

const portalEntryPortal = z.enum(['idr', 'frt', 'aw-plus'])
const portalEntryType = z.enum([
  'essai', 'manifeste', 'charte', 'texte-fondateur',
  'mediation', 'ethique', 'solidarite',
  'projet-habitat', 'urbanisme', 'infrastructure', 'autre',
])
const portalEntryStatus = z.enum(['brouillon', 'soumis', 'en_examen', 'clos'])

const singleLine = z.string().trim().min(1, 'Le titre est requis.').max(160, 'Le titre est trop long.')
  .refine((value) => [...value].every((character) => {
    const code = character.charCodeAt(0)
    return code >= 32 && code !== 127
  }), 'Le titre contient des caractères non autorisés.')

const paragraph = z.string().trim().min(1, 'Le contenu est requis.').max(8000, 'Le contenu est trop long (8 000 caractères au maximum).')
  .refine((value) => [...value].every((character) => {
    const code = character.charCodeAt(0)
    return code === 9 || code === 10 || code === 13 || (code >= 32 && code !== 127)
  }), 'Le contenu contient des caractères non autorisés.')

export const portalEntrySchema = z.object({
  id: uuid,
  portal: portalEntryPortal,
  entryType: portalEntryType,
  title: z.string(),
  body: z.string(),
  status: portalEntryStatus,
  createdAt: z.string(),
  updatedAt: z.string(),
})

export type PortalEntry = z.infer<typeof portalEntrySchema>
export type PortalEntryPortal = z.infer<typeof portalEntryPortal>

export const portalEntriesSnapshotSchema = z.object({
  generatedAt: z.string(),
  entries: z.array(portalEntrySchema),
})

export type PortalEntriesSnapshot = z.infer<typeof portalEntriesSnapshotSchema>

export const portalEntryCommandSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('entry-create'), portal: portalEntryPortal, entryType: portalEntryType, title: singleLine, body: paragraph }),
  z.strictObject({ kind: z.literal('entry-update'), id: uuid, title: singleLine, body: paragraph }),
  z.strictObject({ kind: z.literal('entry-submit'), id: uuid }),
  z.strictObject({ kind: z.literal('entry-delete'), id: uuid }),
])

export type PortalEntryCommand = z.infer<typeof portalEntryCommandSchema>

export const portalEntryStatusLabels: Record<z.infer<typeof portalEntryStatus>, string> = {
  brouillon: 'Brouillon',
  soumis: 'Soumis',
  en_examen: 'En examen',
  clos: 'Clos',
}
