import { useEffect, useRef, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight, X, type LucideIcon } from 'lucide-react'

import { formatDateTime } from '@/lib/member-format'

export const chartColors = ['#1677FF', '#7955E8', '#19C9F5', '#E5B43C', '#22C55E', '#F97316', '#EF4444', '#64748B']

export function AdminCard({
  title, subtitle, action, children, className = '',
}: {
  title?: string
  subtitle?: string
  action?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <section className={`ad-card ${className}`}>
      {(title || action) && (
        <header className="ad-card__head">
          <div>
            {title && <h2>{title}</h2>}
            {subtitle && <p>{subtitle}</p>}
          </div>
          {action}
        </header>
      )}
      {children}
    </section>
  )
}

export function AdminEmpty({
  icon: Icon, title, children, action,
}: {
  icon?: LucideIcon
  title: string
  children?: ReactNode
  action?: ReactNode
}) {
  return (
    <div className="ad-empty">
      {Icon && <span className="ad-empty__icon"><Icon size={22} aria-hidden="true" /></span>}
      <strong>{title}</strong>
      {children && <p>{children}</p>}
      {action}
    </div>
  )
}

export function AdminLoading({ label = 'Chargement des données…' }: { label?: string }) {
  return (
    <div className="ad-loading" role="status">
      <span className="ad-spinner" aria-hidden="true" />
      <span>{label}</span>
    </div>
  )
}

const modalStack: symbol[] = []

export function AdminModal({
  title, subtitle, children, onClose, wide = false,
}: {
  title: string
  subtitle?: string
  children: ReactNode
  onClose: () => void
  wide?: boolean
}) {
  const closeRef = useRef(onClose)
  closeRef.current = onClose
  const idRef = useRef<symbol | null>(null)
  if (idRef.current === null) idRef.current = Symbol('admin-modal')

  useEffect(() => {
    const id = idRef.current
    if (id === null) return
    modalStack.push(id)
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && modalStack[modalStack.length - 1] === id) closeRef.current()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      const index = modalStack.indexOf(id)
      if (index >= 0) modalStack.splice(index, 1)
      window.removeEventListener('keydown', onKey)
    }
  }, [])

  return (
    <div className="ad-modal" role="dialog" aria-modal="true" aria-label={title}>
      <button className="ad-modal__overlay" type="button" aria-label="Fermer la fenêtre" onClick={onClose} />
      <div className={`ad-modal__panel${wide ? ' ad-modal__panel--wide' : ''}`}>
        <header className="ad-modal__head">
          <div>
            <h2>{title}</h2>
            {subtitle && <p>{subtitle}</p>}
          </div>
          <button className="ad-iconbtn" type="button" onClick={onClose} aria-label="Fermer">
            <X size={18} aria-hidden="true" />
          </button>
        </header>
        <div className="ad-modal__body">{children}</div>
      </div>
    </div>
  )
}

export function ConfirmDialog({
  open, title, description, confirmLabel = 'Confirmer', tone = 'primary', busy = false,
  onConfirm, onCancel, children,
}: {
  open: boolean
  title: string
  description: string
  confirmLabel?: string
  tone?: 'primary' | 'danger'
  busy?: boolean
  onConfirm: () => void
  onCancel: () => void
  children?: ReactNode
}) {
  if (!open) return null
  return (
    <AdminModal title={title} onClose={busy ? () => {} : onCancel}>
      <p className="ad-confirm__text">{description}</p>
      {children}
      <div className="ad-confirm__actions">
        <button className="ad-btn ad-btn--ghost" type="button" onClick={onCancel} disabled={busy}>Annuler</button>
        <button
          className={`ad-btn ${tone === 'danger' ? 'ad-btn--danger' : 'ad-btn--primary'}`}
          type="button"
          onClick={onConfirm}
          disabled={busy}
        >
          {busy ? 'Enregistrement…' : confirmLabel}
        </button>
      </div>
    </AdminModal>
  )
}

export function Pagination({
  page, pageCount, onChange,
}: {
  page: number
  pageCount: number
  onChange: (page: number) => void
}) {
  if (pageCount <= 1) return null
  return (
    <nav className="ad-pagination" aria-label="Pagination">
      <button className="ad-btn ad-btn--ghost ad-btn--small" type="button" onClick={() => onChange(page - 1)} disabled={page <= 1}>
        <ChevronLeft size={15} aria-hidden="true" /> Précédent
      </button>
      <span>Page {page} / {pageCount}</span>
      <button className="ad-btn ad-btn--ghost ad-btn--small" type="button" onClick={() => onChange(page + 1)} disabled={page >= pageCount}>
        Suivant <ChevronRight size={15} aria-hidden="true" />
      </button>
    </nav>
  )
}

export function DonutChart({
  slices, centerValue, centerLabel, size = 168,
}: {
  slices: { label: string; value: number; color?: string }[]
  centerValue: string | number
  centerLabel: string
  size?: number
}) {
  const total = slices.reduce((sum, slice) => sum + slice.value, 0)
  const radius = 54
  const circumference = 2 * Math.PI * radius
  let offset = 0
  return (
    <svg className="ad-donut" viewBox="0 0 140 140" width={size} height={size} role="img" aria-label={`${centerLabel} : ${centerValue}`}>
      <circle cx="70" cy="70" r={radius} fill="none" stroke="rgba(148,163,184,0.16)" strokeWidth="16" />
      {total > 0 && slices.map((slice, index) => {
        const length = (slice.value / total) * circumference
        const dash = `${length} ${circumference - length}`
        const element = (
          <circle
            key={slice.label}
            cx="70"
            cy="70"
            r={radius}
            fill="none"
            stroke={slice.color ?? chartColors[index % chartColors.length]}
            strokeWidth="16"
            strokeDasharray={dash}
            strokeDashoffset={-offset}
            transform="rotate(-90 70 70)"
            strokeLinecap="butt"
          >
            <title>{slice.label} : {slice.value}</title>
          </circle>
        )
        offset += length
        return element
      })}
      <text x="70" y="68" textAnchor="middle" className="ad-donut__value">{centerValue}</text>
      <text x="70" y="84" textAnchor="middle" className="ad-donut__label">{centerLabel}</text>
    </svg>
  )
}

export function LineChart({
  points, color = '#19C9F5', height = 190,
}: {
  points: { label: string; value: number }[]
  color?: string
  height?: number
}) {
  const width = 660
  const padding = { left: 44, right: 18, top: 16, bottom: 30 }
  const plotWidth = width - padding.left - padding.right
  const plotHeight = height - padding.top - padding.bottom
  const maxValue = Math.max(1, ...points.map((point) => point.value))
  const roundedMax = maxValue <= 4 ? maxValue : Math.ceil(maxValue / 5) * 5
  const coords = points.map((point, index) => {
    const x = padding.left + (points.length === 1 ? plotWidth / 2 : (index / (points.length - 1)) * plotWidth)
    const y = padding.top + plotHeight - (point.value / roundedMax) * plotHeight
    return { ...point, x, y }
  })
  const line = coords.map((point) => `${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(' ')
  const area = coords.length > 0
    ? `M ${coords[0].x.toFixed(1)} ${(padding.top + plotHeight).toFixed(1)} L ${coords.map((point) => `${point.x.toFixed(1)} ${point.y.toFixed(1)}`).join(' L ')} L ${coords[coords.length - 1].x.toFixed(1)} ${(padding.top + plotHeight).toFixed(1)} Z`
    : ''
  const ticks = [0, 0.5, 1]
  return (
    <div className="ad-chart">
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Graphique d’évolution">
        <defs>
          <linearGradient id={`ad-area-${color.replace('#', '')}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.34" />
            <stop offset="100%" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>
        {ticks.map((tick) => {
          const y = padding.top + plotHeight - tick * plotHeight
          return (
            <g key={tick}>
              <line x1={padding.left} y1={y} x2={width - padding.right} y2={y} stroke="rgba(148,163,184,0.16)" strokeDasharray="4 5" />
              <text x={padding.left - 8} y={y + 4} textAnchor="end" className="ad-chart__axis">{Math.round(roundedMax * tick)}</text>
            </g>
          )
        })}
        {area && <path d={area} fill={`url(#ad-area-${color.replace('#', '')})`} />}
        {coords.length > 1 && <polyline points={line} fill="none" stroke={color} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />}
        {coords.map((point, index) => (
          <g key={`${point.label}-${index}`}>
            <circle cx={point.x} cy={point.y} r="4" fill="#07152E" stroke={color} strokeWidth="2.5">
              <title>{point.label} : {point.value}</title>
            </circle>
            {(points.length <= 8 || index % 2 === 0 || index === points.length - 1) && (
              <text x={point.x} y={height - 8} textAnchor="middle" className="ad-chart__axis">
                {point.label}
              </text>
            )}
          </g>
        ))}
      </svg>
    </div>
  )
}

export function BarList({
  items, total,
}: {
  items: { label: string; value: number; color?: string }[]
  total?: number
}) {
  const max = Math.max(1, ...items.map((item) => item.value))
  const sum = total ?? items.reduce((value, item) => value + item.value, 0)
  return (
    <div className="ad-bars">
      {items.map((item, index) => (
        <div className="ad-bars__row" key={item.label}>
          <div className="ad-bars__label">
            <span>{item.label}</span>
            <strong>{item.value}{sum > 0 ? ` · ${Math.round((item.value / sum) * 100)} %` : ''}</strong>
          </div>
          <div className="ad-bars__track">
            <span style={{ width: `${(item.value / max) * 100}%`, background: item.color ?? chartColors[index % chartColors.length] }} />
          </div>
        </div>
      ))}
    </div>
  )
}

export function Sparkline({ values, color = '#19C9F5' }: { values: number[]; color?: string }) {
  const width = 120
  const height = 38
  const max = Math.max(1, ...values)
  const points = values.map((value, index) => {
    const x = values.length === 1 ? width / 2 : (index / (values.length - 1)) * width
    const y = height - 4 - (value / max) * (height - 8)
    return `${x.toFixed(1)},${y.toFixed(1)}`
  }).join(' ')
  return (
    <svg className="ad-spark" viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
      <polyline points={points} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  )
}

export function formatLongDate(value: string | null | undefined) {
  if (!value) return '—'
  const date = new Date(value.length === 10 ? `${value}T12:00:00Z` : value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long', timeZone: UTC_FOR_DATE(value) }).format(date)
}

function UTC_FOR_DATE(value: string) {
  return value.length === 10 ? 'UTC' : undefined
}

export function formatDateTimeSafe(value: string | null | undefined) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return formatDateTime(value)
}

export function shortMonthLabel(month: string) {
  const [year, monthNumber] = month.split('-')
  const names = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.']
  const index = Number(monthNumber) - 1
  return `${names[index] ?? monthNumber} ${year?.slice(2) ?? ''}`
}

export function downloadCsv(filename: string, rows: (string | number | null | undefined)[][]) {
  const escape = (value: string | number | null | undefined) => {
    const text = value === null || value === undefined ? '' : String(value)
    return /[",;\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
  }
  const content = '\uFEFF' + rows.map((row) => row.map(escape).join(';')).join('\r\n')
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  URL.revokeObjectURL(url)
}

export function StatusPill({ tone, children }: { tone: 'green' | 'red' | 'amber' | 'blue' | 'violet' | 'slate' | 'cyan'; children: ReactNode }) {
  return <span className={`ad-pill ad-pill--${tone}`}>{children}</span>
}

export const auditActionLabels: Record<string, string> = {
  'admin-session-open': 'Ouverture de session administrateur',
  'admin-session-close': 'Fermeture de session administrateur',
  'session-open': 'Ouverture de session administrateur',
  'session-close': 'Fermeture de session administrateur',
  'admin-access': 'Tentative d’accès administrateur',
  'session-check': 'Vérification de session',
  'permission-check': 'Vérification de permission',
  'admin-member-suspend': 'Suspension d’un membre',
  'admin-member-reactivate': 'Réactivation d’un membre',
  'admin-application-status': 'Décision sur une candidature',
  'admin-application-note': 'Note interne sur une candidature',
  'admin-access-change': 'Modification d’un accès portail',
  'admin-stage-change': 'Validation d’une étape PDHF',
  'admin-resource-publish': 'Publication d’une ressource',
  'admin-resource-withdraw': 'Retrait d’une ressource',
  'admin-announcement-publish': 'Publication d’une annonce',
  'admin-announcement-withdraw': 'Retrait d’une annonce',
  'admin-grant': 'Ajout d’un administrateur',
  'admin-update': 'Modification d’un administrateur',
  'admin-session-revoke': 'Révocation d’une session administrateur',
  'admin-network-sponsor-correct': 'Correction d’une relation de parrainage',
}

export function auditActionLabel(action: string) {
  return auditActionLabels[action] ?? action
}

export function formatDetails(details: Record<string, unknown>) {
  const entries = Object.entries(details).filter(([, value]) => value !== null && value !== undefined && value !== '')
  if (entries.length === 0) return '—'
  return entries.map(([key, value]) => `${key} : ${typeof value === 'object' ? JSON.stringify(value) : String(value)}`).join(' · ')
}

export function formatPercent(part: number, total: number) {
  if (total <= 0) return '0 %'
  return `${Math.round((part / total) * 100)} %`
}

export function daysAgoIso(days: number) {
  const since = new Date()
  since.setHours(0, 0, 0, 0)
  since.setDate(since.getDate() - (days - 1))
  return since.toISOString()
}

export function isWithinDays(value: string | null | undefined, days: number) {
  if (!value) return false
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return false
  return date.getTime() >= new Date(daysAgoIso(days)).getTime()
}
