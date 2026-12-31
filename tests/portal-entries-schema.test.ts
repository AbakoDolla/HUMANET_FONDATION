import { describe, expect, it } from 'vitest'

import {
  portalEntriesSnapshotSchema,
  portalEntryCommandSchema,
} from '../src/lib/portal-entries-schema'

describe('portal entries schema', () => {
  it('accepte une création valide', () => {
    const parsed = portalEntryCommandSchema.safeParse({
      kind: 'entry-create',
      portal: 'idr',
      entryType: 'essai',
      title: 'Essai sur la fraternité',
      body: 'Première ligne.\nSeconde ligne.',
    })
    expect(parsed.success).toBe(true)
  })

  it('refuse un contenu trop long', () => {
    const parsed = portalEntryCommandSchema.safeParse({
      kind: 'entry-create',
      portal: 'frt',
      entryType: 'mediation',
      title: 'Dossier',
      body: 'a'.repeat(8001),
    })
    expect(parsed.success).toBe(false)
  })

  it('refuse un titre vide et un identifiant invalide', () => {
    expect(portalEntryCommandSchema.safeParse({ kind: 'entry-create', portal: 'aw-plus', entryType: 'urbanisme', title: '   ', body: 'Texte' }).success).toBe(false)
    expect(portalEntryCommandSchema.safeParse({ kind: 'entry-submit', id: 'pas-un-uuid' }).success).toBe(false)
  })

  it('valide un instantané de documents', () => {
    const parsed = portalEntriesSnapshotSchema.safeParse({
      generatedAt: '2026-12-29T10:00:00.000Z',
      entries: [{
        id: '11111111-1111-4111-8111-111111111111',
        portal: 'frt',
        entryType: 'ethique',
        title: 'Question',
        body: 'Texte',
        status: 'brouillon',
        createdAt: '2026-12-29T10:00:00.000Z',
        updatedAt: '2026-12-29T10:00:00.000Z',
      }],
    })
    expect(parsed.success).toBe(true)
  })
})
