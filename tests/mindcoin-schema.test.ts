import { describe, expect, it } from 'vitest'

import {
  adminMindcoinCommandSchema,
  mindcoinCashoutConfirmSchema,
  mindcoinCashoutTicketSchema,
  mindcoinSnapshotSchema,
} from '../src/lib/mindcoin-schema.ts'

const memberId = '7ef59e7a-80b5-49fb-afbb-703d40b45177'
const baseIssue = {
  kind: 'mindcoin-issue' as const,
  memberId,
  direction: 'achat' as const,
  tier: 'classique' as const,
  units: 24,
  serviceLabel: 'Tranche 1 formation SAVE',
  reference: 'LIFEBANK-2026-001',
}

describe('MindCoin validation', () => {
  it('accepts Classique with a free amount and fixed tiers with their exact amounts', () => {
    expect(adminMindcoinCommandSchema.safeParse({ ...baseIssue, units: 24 }).success).toBe(true)
    expect(adminMindcoinCommandSchema.safeParse({ ...baseIssue, tier: 'bronze', units: 500 }).success).toBe(true)
    expect(adminMindcoinCommandSchema.safeParse({ ...baseIssue, tier: 'silver', units: 1500 }).success).toBe(true)
    expect(adminMindcoinCommandSchema.safeParse({ ...baseIssue, tier: 'gold', units: 2500 }).success).toBe(true)
    expect(adminMindcoinCommandSchema.safeParse({ ...baseIssue, tier: 'bronze', units: 499 }).success).toBe(false)
    expect(adminMindcoinCommandSchema.safeParse({ ...baseIssue, tier: 'gold', units: 2600 }).success).toBe(false)
  })

  it('restricts commission lots to Classique and rejects unexpected fields', () => {
    expect(adminMindcoinCommandSchema.safeParse({ ...baseIssue, direction: 'commission', tier: 'classique', units: 250 }).success).toBe(true)
    expect(adminMindcoinCommandSchema.safeParse({ ...baseIssue, direction: 'commission', tier: 'bronze', units: 500 }).success).toBe(false)
    expect(adminMindcoinCommandSchema.safeParse({ ...baseIssue, extra: true }).success).toBe(false)
    expect(adminMindcoinCommandSchema.safeParse({ ...baseIssue, reference: '   ' }).success).toBe(false)
  })

  it('requires a password and a ticket code for the two cashout actions', () => {
    expect(mindcoinCashoutTicketSchema.safeParse({ password: 'secret' }).success).toBe(true)
    expect(mindcoinCashoutTicketSchema.safeParse({ password: '' }).success).toBe(false)
    expect(mindcoinCashoutConfirmSchema.safeParse({ ticketId: 'ticket', ticketCode: 'IC-ABCDEF1234', password: 'secret' }).success).toBe(true)
    expect(mindcoinCashoutConfirmSchema.safeParse({ ticketId: 'ticket', ticketCode: '', password: 'secret' }).success).toBe(false)
    expect(mindcoinCashoutConfirmSchema.safeParse({ ticketId: 'ticket', ticketCode: 'IC-ABCDEF1234', password: 'secret', extra: 1 }).success).toBe(false)
  })

  it('validates a member MindCoin snapshot with lots, active ticket and receipts', () => {
    const snapshot = {
      generatedAt: '2026-12-29T10:00:00.000Z',
      grossUnits: 24,
      grossUsd: 24,
      purchaseUnits: 24,
      commissionUnits: 0,
      availableUnits: 24,
      availableUsd: 24,
      lots: [{
        id: 'lot-1', direction: 'achat', tier: 'classique', units: 24, remainingUnits: 24,
        durationHours: 24, serviceLabel: 'Tranche 1', reference: 'REF-1',
        startsAt: '2026-12-29T10:00:00.000Z', expiresAt: '2026-12-30T10:00:00.000Z', status: 'actif',
      }],
      activeTicket: {
        id: 'ticket-1', ticketCode: 'IC-ABCDEF1234', amountUnits: 24, amountUsd: 24,
        status: 'ticket_emis', issuedAt: '2026-12-29T10:00:00.000Z', expiresAt: '2026-12-29T10:15:00.000Z',
        confirmedAt: null, receiptCode: null, point: null,
      },
      tickets: [],
    }
    expect(mindcoinSnapshotSchema.safeParse(snapshot).success).toBe(true)
    expect(mindcoinSnapshotSchema.safeParse({ ...snapshot, availableUnits: -1 }).success).toBe(false)
    expect(mindcoinSnapshotSchema.safeParse({ ...snapshot, lots: [{ ...snapshot.lots[0], status: 'inconnu' }] }).success).toBe(false)
  })
})
