import { useEffect, useMemo, useState } from 'react'
import { Network } from 'lucide-react'

import { formatDateTime, type Loadable } from '@/lib/member-format'
import type { GenealogyDownline, GenealogySnapshot } from '@/lib/genealogy-schema'
import {
  mindcoinDirectionLabels,
  mindcoinTierLabels,
  type MindcoinLot,
  type MindcoinSnapshot,
} from '@/lib/mindcoin-schema'
import { getGenealogy, PortalError } from '@/lib/portal-api'

function formatUnits(value: number) {
  return new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 }).format(value)
}

export function GenerationsBarChart({ downline }: { downline: GenealogyDownline[] }) {
  const slots = useMemo(() => {
    const depths = downline.map((member) => member.depth)
    const maxDepth = Math.max(9, ...depths)
    const list = Array.from({ length: 9 }, (_, index) => {
      const depth = index + 1
      return { label: `H${depth}G`, count: depths.filter((value) => value === depth).length }
    })
    if (maxDepth > 9) {
      list.push({ label: '>H9G', count: depths.filter((value) => value > 9).length })
    }
    return list
  }, [downline])

  if (downline.length === 0) {
    return (
      <div className="ht-chart-empty">
        Aucun membre dans votre réseau pour le moment. Les barres apparaîtront dès qu’un filleul sera rattaché à
        votre généalogie.
      </div>
    )
  }

  const max = Math.max(1, ...slots.map((slot) => slot.count))

  return (
    <div
      className="ht-bars"
      role="img"
      aria-label={`Répartition des membres du réseau par génération, total ${downline.length} membres`}
    >
      {slots.map((slot) => (
        <div className="ht-bars__col" key={slot.label} title={`${slot.label} : ${slot.count} membre${slot.count > 1 ? 's' : ''}`}>
          <span className="ht-bars__value">{slot.count > 0 ? slot.count : ''}</span>
          <div className="ht-bars__track">
            <span className="ht-bars__fill" style={{ height: `${(slot.count / max) * 100}%` }} />
          </div>
          <span className="ht-bars__label">{slot.label}</span>
        </div>
      ))}
    </div>
  )
}

export function MindCoinDirectionChart({ snapshot }: { snapshot: MindcoinSnapshot }) {
  const totals = useMemo(() => {
    let achat = 0
    let commission = 0
    for (const lot of snapshot.lots) {
      if (lot.direction === 'achat') achat += lot.remainingUnits
      else commission += lot.remainingUnits
    }
    return { achat, commission }
  }, [snapshot.lots])

  const total = totals.achat + totals.commission
  if (total <= 0) return null

  const max = Math.max(1, totals.achat, totals.commission)
  const rows = [
    { key: 'achat' as const, label: mindcoinDirectionLabels.achat, value: totals.achat },
    { key: 'commission' as const, label: mindcoinDirectionLabels.commission, value: totals.commission },
  ]

  return (
    <div
      className="ht-dir-bars"
      role="img"
      aria-label={`Unités MindCoin restantes par origine, total ${formatUnits(total)} iC`}
    >
      {rows.map((row) => (
        <div className="ht-dir-row" key={row.key}>
          <div className="ht-dir-row__head">
            <strong>{row.label}</strong>
            <span>{formatUnits(row.value)} iC</span>
          </div>
          <div className="ht-dir-row__track">
            <span
              className={`ht-dir-row__fill ht-dir-row__fill--${row.key}`}
              style={{ width: `${(row.value / max) * 100}%` }}
            />
          </div>
        </div>
      ))}
      <p className="ht-chart__legend">Unités restantes par origine · Total restant : {formatUnits(total)} iC</p>
    </div>
  )
}

export function MindCoinLotsChart({ lots }: { lots: MindcoinLot[] }) {
  if (lots.length === 0) {
    return (
      <div className="ht-chart-empty">
        Aucun lot MindCoin enregistré. Les barres apparaîtront après le crédit d’un lot par l’administration, sur
        opération LIFEBANK confirmée.
      </div>
    )
  }

  return (
    <div className="ht-lot-bars">
      {lots.map((lot) => {
        const percent = lot.units > 0
          ? Math.max(0, Math.min(100, (lot.remainingUnits / lot.units) * 100))
          : 0
        return (
          <div className="ht-lot-bar" key={lot.id}>
            <div className="ht-lot-bar__head">
              <span>
                <strong>{mindcoinTierLabels[lot.tier]}</strong> · {mindcoinDirectionLabels[lot.direction]}
              </span>
              <span>{formatUnits(lot.remainingUnits)} / {formatUnits(lot.units)} iC</span>
            </div>
            <div
              className="ht-lot-bar__track"
              role="img"
              aria-label={`Lot ${lot.reference} : ${Math.round(percent)} % restant`}
            >
              <span
                className={`ht-lot-bar__fill ht-lot-bar__fill--${lot.direction}`}
                style={{ width: `${percent}%` }}
              />
            </div>
            <small>
              Réf. {lot.reference} · {Math.round(percent)} % restant · Fin {formatDateTime(lot.expiresAt)}
            </small>
          </div>
        )
      })}
    </div>
  )
}

export function HtradeChartsPanel() {
  const [genealogy, setGenealogy] = useState<Loadable<GenealogySnapshot>>({ kind: 'loading' })

  useEffect(() => {
    let active = true
    getGenealogy()
      .then((data) => { if (active) setGenealogy({ kind: 'ready', data }) })
      .catch((failure: unknown) => {
        if (active) {
          setGenealogy({
            kind: 'error',
            message: failure instanceof PortalError ? failure.message : 'Votre réseau est momentanément indisponible.',
          })
        }
      })
    return () => { active = false }
  }, [])

  return (
    <section className="portal-panel">
      <div className="portal-panel__head">
        <div>
          <span className="portal-eyebrow">Graphiques</span>
          <h2>Réseau par génération · H1G à H9G</h2>
        </div>
        <Network size={18} aria-hidden="true" />
      </div>
      <p className="portal-muted">
        Source : votre généalogie réelle · Période : situation actuelle · Unité : membres. Ce graphique présente
        uniquement votre réseau. Les graphiques de marché se trouvent dans le terminal boursier et les graphiques
        MindCoin dans la section MindCoin.
      </p>
      {genealogy.kind === 'loading' && <div className="portal-loading" role="status">Chargement du réseau…</div>}
      {genealogy.kind === 'error' && <div className="portal-alert" role="alert">{genealogy.message}</div>}
      {genealogy.kind === 'ready' && <GenerationsBarChart downline={genealogy.data.downline} />}
    </section>
  )
}
