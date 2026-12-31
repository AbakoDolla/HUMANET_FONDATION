import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Coins, MapPin, Plus, ReceiptText, RefreshCw } from 'lucide-react'

import { AdminCard, AdminEmpty, AdminLoading } from '@/components/admin/admin-ui'
import { formatDateTime } from '@/lib/member-format'
import {
  mindcoinDirectionLabels,
  mindcoinDirections,
  mindcoinLotStatusLabels,
  mindcoinTierLabels,
  mindcoinTierUnits,
  mindcoinTiers,
  type AdminMindcoinCommand,
  type AdminMindcoinSnapshot,
  type MindcoinDirection,
  type MindcoinTier,
} from '@/lib/mindcoin-schema'
import { getAdminMindcoin, runAdminMindcoinCommand } from '@/lib/admin-api'
import { PortalError } from '@/lib/portal-api'

function formatNumber(value: number) {
  return new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 }).format(value)
}

type LoadState = { kind: 'loading' } | { kind: 'ready'; data: AdminMindcoinSnapshot } | { kind: 'error'; message: string }

export function AdminMindcoinView() {
  const [state, setState] = useState<LoadState>({ kind: 'loading' })
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  const [memberId, setMemberId] = useState('')
  const [direction, setDirection] = useState<MindcoinDirection>('achat')
  const [tier, setTier] = useState<MindcoinTier>('classique')
  const [units, setUnits] = useState('24')
  const [serviceLabel, setServiceLabel] = useState('')
  const [reference, setReference] = useState('')

  const [pointId, setPointId] = useState<string | null>(null)
  const [pointLabel, setPointLabel] = useState('')
  const [pointCity, setPointCity] = useState('')
  const [pointCountry, setPointCountry] = useState('')
  const [pointAddress, setPointAddress] = useState('')
  const [pointContact, setPointContact] = useState('')
  const [pointHours, setPointHours] = useState('')

  const reload = useCallback(async () => {
    try {
      setState({ kind: 'ready', data: await getAdminMindcoin() })
    } catch (failure) {
      setState({
        kind: 'error',
        message: failure instanceof PortalError ? failure.message : 'Les informations MindCoin sont momentanément indisponibles.',
      })
    }
  }, [])

  useEffect(() => {
    let active = true
    getAdminMindcoin()
      .then((data) => { if (active) setState({ kind: 'ready', data }) })
      .catch((failure: unknown) => {
        if (active) {
          setState({
            kind: 'error',
            message: failure instanceof PortalError ? failure.message : 'Les informations MindCoin sont momentanément indisponibles.',
          })
        }
      })
    return () => { active = false }
  }, [])

  const snapshot = state.kind === 'ready' ? state.data : null

  const membersById = useMemo(() => {
    const map = new Map<string, string>()
    snapshot?.members.forEach((member) => map.set(member.userId, `${member.firstName} ${member.lastName} · #${member.humanetId}`))
    return map
  }, [snapshot])

  const run = async (command: AdminMindcoinCommand, success: string) => {
    if (busy) return false
    setBusy(true)
    setMessage('')
    setError('')
    try {
      await runAdminMindcoinCommand(command)
    } catch (failure) {
      setError(failure instanceof PortalError ? failure.message : 'La modification n’a pas pu être enregistrée.')
      setBusy(false)
      return false
    }
    await reload()
    setMessage(success)
    setBusy(false)
    return true
  }

  const submitLot = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!memberId) {
      setError('Sélectionnez un membre.')
      return
    }
    const numericUnits = Number(units.replace(',', '.'))
    if (!Number.isFinite(numericUnits) || numericUnits <= 0) {
      setError('Indiquez un montant MindCoin valide.')
      return
    }
    const ok = await run({
      kind: 'mindcoin-issue',
      memberId,
      direction,
      tier,
      units: numericUnits,
      serviceLabel,
      reference,
    }, `Lot MindCoin enregistré : ${formatNumber(numericUnits)} iC.`)
    if (ok) {
      setServiceLabel('')
      setReference('')
    }
  }

  const submitPoint = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const command: AdminMindcoinCommand = {
      kind: 'frt-point-save',
      ...(pointId ? { id: pointId } : {}),
      label: pointLabel,
      city: pointCity,
      country: pointCountry,
      address: pointAddress,
      contact: pointContact,
      hours: pointHours,
    }
    const ok = await run(command, pointId ? 'Point de retrait FRT mis à jour.' : 'Point de retrait FRT ajouté.')
    if (ok) {
      setPointId(null)
      setPointLabel('')
      setPointCity('')
      setPointCountry('')
      setPointAddress('')
      setPointContact('')
      setPointHours('')
    }
  }

  const editPoint = (point: AdminMindcoinSnapshot['points'][number]) => {
    setPointId(point.id)
    setPointLabel(point.label)
    setPointCity(point.city)
    setPointCountry(point.country)
    setPointAddress(point.address)
    setPointContact(point.contact)
    setPointHours(point.hours ?? '')
  }

  if (state.kind === 'loading') return <AdminLoading label="Chargement du module MindCoin…" />
  if (state.kind === 'error') {
    return (
      <AdminEmpty icon={Coins} title="Module MindCoin indisponible">
        {state.message}
        <div className="ad-actions" style={{ marginTop: 12, justifyContent: 'center' }}>
          <button className="ad-btn ad-btn--primary" type="button" onClick={() => { void reload() }}>Réessayer</button>
        </div>
      </AdminEmpty>
    )
  }
  if (!snapshot) return null

  const onTierChange = (next: MindcoinTier) => {
    setTier(next)
    if (next !== 'classique') setUnits(String(mindcoinTierUnits[next]))
    else if (Number(units) > 0 && [500, 1500, 2500].includes(Number(units))) setUnits('24')
  }

  const onDirectionChange = (next: MindcoinDirection) => {
    setDirection(next)
    if (next === 'commission') {
      setTier('classique')
      if ([500, 1500, 2500].includes(Number(units))) setUnits('250')
    }
  }

  return (
    <div className="ad-grid">
      <header className="ad-card__head" style={{ marginBottom: 0 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: '1.05rem', color: '#fff' }}>MindCoin (iC) — économie temporelle</h2>
          <p>1 iC = 1 $ = 1 h. Enregistrez les lots issus d’opérations LIFEBANK confirmées et gérez les points de retrait FRT.</p>
        </div>
        <button className="ad-btn ad-btn--ghost ad-btn--small" type="button" onClick={() => { void reload() }} disabled={busy}>
          <RefreshCw size={14} aria-hidden="true" /> Actualiser
        </button>
      </header>

      {message && <div className="ad-success-banner" role="status">{message}</div>}
      {error && <div className="ad-error-banner" role="alert">{error}</div>}

      {!snapshot.canManage && (
        <div className="ad-alert-strip">Votre rôle permet la consultation uniquement. La permission finance.manage est requise pour enregistrer un lot ou un point FRT.</div>
      )}

      <div className="ad-grid ad-grid--two">
        {snapshot.canManage && (
          <AdminCard title="Créditer un lot MindCoin" subtitle="À utiliser uniquement après une opération LIFEBANK confirmée.">
            <form className="ad-form" onSubmit={(event) => { void submitLot(event) }}>
              <label className="ad-field">
                <span>Membre</span>
                <select className="ad-select" value={memberId} onChange={(event) => setMemberId(event.target.value)} required disabled={busy}>
                  <option value="">Sélectionner un membre…</option>
                  {snapshot.members.map((member) => (
                    <option key={member.userId} value={member.userId}>
                      {member.firstName} {member.lastName} · #{member.humanetId} · {member.email}
                    </option>
                  ))}
                </select>
              </label>
              <label className="ad-field">
                <span>Sens MindCoin</span>
                <select className="ad-select" value={direction} onChange={(event) => onDirectionChange(event.target.value as MindcoinDirection)} disabled={busy}>
                  {mindcoinDirections.map((value) => (
                    <option key={value} value={value}>{mindcoinDirectionLabels[value]}</option>
                  ))}
                </select>
              </label>
              <label className="ad-field">
                <span>Palier</span>
                <select className="ad-select" value={tier} onChange={(event) => onTierChange(event.target.value as MindcoinTier)} disabled={busy || direction === 'commission'}>
                  {mindcoinTiers.map((value) => (
                    <option key={value} value={value}>{mindcoinTierLabels[value]}</option>
                  ))}
                </select>
              </label>
              <label className="ad-field">
                <span>Unités iC (= $ = heures)</span>
                <input
                  className="ad-input"
                  type="number"
                  min="0.01"
                  max="1000000"
                  step="0.01"
                  value={units}
                  onChange={(event) => setUnits(event.target.value)}
                  required
                  disabled={busy || tier !== 'classique'}
                />
              </label>
              <label className="ad-field">
                <span>Libellé du service ou de la commission</span>
                <input className="ad-input" type="text" maxLength={160} value={serviceLabel} onChange={(event) => setServiceLabel(event.target.value)} required disabled={busy} placeholder="Ex. Tranche 1 formation SAVE" />
              </label>
              <label className="ad-field">
                <span>Référence de l’opération</span>
                <input className="ad-input" type="text" maxLength={80} value={reference} onChange={(event) => setReference(event.target.value)} required disabled={busy} placeholder="Référence unique pour ce membre" />
              </label>
              <p className="ad-field" style={{ margin: 0 }}>
                Direction achat : palier libre en Classique (ex. 24 iC = 24 $ = 24 h) ou Bronze 500 / Silver 1 500 / Gold 2 500. Direction commission : Classique uniquement.
              </p>
              <button className="ad-btn ad-btn--primary" type="submit" disabled={busy}>
                <Plus size={14} aria-hidden="true" /> {busy ? 'Enregistrement…' : 'Enregistrer le lot'}
              </button>
            </form>
          </AdminCard>
        )}

        <AdminCard title="Points de retrait FRT" subtitle="Coordonnées remises dans le reçu après la 2ème action de décaissement.">
          {snapshot.canManage && (
            <form className="ad-form ad-form--bordered" onSubmit={(event) => { void submitPoint(event) }}>
              <h3><MapPin size={14} aria-hidden="true" /> {pointId ? 'Modifier un point FRT' : 'Ajouter un point FRT'}</h3>
              <label className="ad-field">
                <span>Nom du point</span>
                <input className="ad-input" type="text" maxLength={120} value={pointLabel} onChange={(event) => setPointLabel(event.target.value)} required disabled={busy} />
              </label>
              <div className="ad-grid ad-grid--two">
                <label className="ad-field">
                  <span>Ville</span>
                  <input className="ad-input" type="text" maxLength={80} value={pointCity} onChange={(event) => setPointCity(event.target.value)} required disabled={busy} />
                </label>
                <label className="ad-field">
                  <span>Pays</span>
                  <input className="ad-input" type="text" maxLength={80} value={pointCountry} onChange={(event) => setPointCountry(event.target.value)} required disabled={busy} />
                </label>
              </div>
              <label className="ad-field">
                <span>Adresse</span>
                <input className="ad-input" type="text" maxLength={300} value={pointAddress} onChange={(event) => setPointAddress(event.target.value)} required disabled={busy} />
              </label>
              <label className="ad-field">
                <span>Contact</span>
                <input className="ad-input" type="text" maxLength={160} value={pointContact} onChange={(event) => setPointContact(event.target.value)} required disabled={busy} />
              </label>
              <label className="ad-field">
                <span>Horaires (optionnel)</span>
                <input className="ad-input" type="text" maxLength={120} value={pointHours} onChange={(event) => setPointHours(event.target.value)} disabled={busy} />
              </label>
              <div className="ad-actions">
                <button className="ad-btn ad-btn--primary" type="submit" disabled={busy}>{pointId ? 'Mettre à jour' : 'Ajouter le point'}</button>
                {pointId && (
                  <button className="ad-btn ad-btn--ghost" type="button" disabled={busy} onClick={() => { setPointId(null); setPointLabel(''); setPointCity(''); setPointCountry(''); setPointAddress(''); setPointContact(''); setPointHours('') }}>
                    Annuler
                  </button>
                )}
              </div>
            </form>
          )}
          {snapshot.points.length === 0 ? (
            <AdminEmpty icon={MapPin} title="Aucun point de retrait FRT configuré">
              Le 2ème action de décaissement ne peut pas produire de reçu tant qu’aucun point FRT actif n’est enregistré.
            </AdminEmpty>
          ) : (
            <div className="ad-table-wrap" style={{ marginTop: 12 }}>
              <table className="ad-table">
                <thead>
                  <tr>
                    <th>Point</th>
                    <th>Adresse</th>
                    <th>Contact</th>
                    <th>Statut</th>
                    {snapshot.canManage && <th>Actions</th>}
                  </tr>
                </thead>
                <tbody>
                  {snapshot.points.map((point) => (
                    <tr key={point.id}>
                      <td><strong>{point.label}</strong><small>{point.city}, {point.country}</small></td>
                      <td className="ad-table__details">{point.address}{point.hours ? ` · ${point.hours}` : ''}</td>
                      <td>{point.contact}</td>
                      <td>{point.active ? 'Actif' : 'Inactif'}</td>
                      {snapshot.canManage && (
                        <td>
                          <div className="ad-actions">
                            <button className="ad-btn ad-btn--ghost ad-btn--small" type="button" disabled={busy} onClick={() => editPoint(point)}>Modifier</button>
                            <button
                              className="ad-btn ad-btn--ghost ad-btn--small"
                              type="button"
                              disabled={busy}
                              onClick={() => { void run({ kind: 'frt-point-toggle', id: point.id, active: !point.active }, point.active ? 'Point désactivé.' : 'Point activé.') }}
                            >
                              {point.active ? 'Désactiver' : 'Activer'}
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </AdminCard>
      </div>

      <AdminCard title={`Lots MindCoin (${snapshot.lots.length})`} subtitle="Unités restantes calculées par le serveur selon le temps écoulé.">
        {snapshot.lots.length === 0 ? (
          <AdminEmpty icon={Coins} title="Aucun lot MindCoin enregistré">Utilisez le formulaire ci-dessus après une opération LIFEBANK confirmée.</AdminEmpty>
        ) : (
          <div className="ad-table-wrap">
            <table className="ad-table">
              <thead>
                <tr>
                  <th>Membre</th>
                  <th>Origine</th>
                  <th>Palier</th>
                  <th>Unités</th>
                  <th>Restant</th>
                  <th>Durée</th>
                  <th>Début</th>
                  <th>Fin</th>
                  <th>Statut</th>
                </tr>
              </thead>
              <tbody>
                {snapshot.lots.map((lot) => (
                  <tr key={lot.id}>
                    <td><strong>{membersById.get(lot.userId) ?? 'Membre'}</strong></td>
                    <td>{mindcoinDirectionLabels[lot.direction]}<small>{lot.serviceLabel} · Réf. {lot.reference}</small></td>
                    <td>{mindcoinTierLabels[lot.tier]}</td>
                    <td>{formatNumber(lot.units)} iC</td>
                    <td>{formatNumber(lot.remainingUnits)} iC</td>
                    <td>{formatNumber(lot.durationHours)} h</td>
                    <td>{formatDateTime(lot.startsAt)}</td>
                    <td>{formatDateTime(lot.expiresAt)}</td>
                    <td>{mindcoinLotStatusLabels[lot.status]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </AdminCard>

      <AdminCard title={`Tickets et reçus (${snapshot.tickets.length})`} subtitle="Journal des demandes de décaissement, y compris tickets expirés.">
        {snapshot.tickets.length === 0 ? (
          <AdminEmpty icon={ReceiptText} title="Aucun décaissement">Aucune demande de ticket n’a encore été faite par un membre.</AdminEmpty>
        ) : (
          <div className="ad-table-wrap">
            <table className="ad-table">
              <thead>
                <tr>
                  <th>Membre</th>
                  <th>Ticket</th>
                  <th>Montant</th>
                  <th>Émission</th>
                  <th>Expiration</th>
                  <th>Statut</th>
                  <th>Reçu / Point FRT</th>
                </tr>
              </thead>
              <tbody>
                {snapshot.tickets.map((ticket) => (
                  <tr key={ticket.id}>
                    <td><strong>{membersById.get(ticket.userId) ?? 'Membre'}</strong></td>
                    <td>{ticket.ticketCode}</td>
                    <td>{formatNumber(ticket.amountUnits)} iC <small>{formatNumber(ticket.amountUsd)} $</small></td>
                    <td>{formatDateTime(ticket.issuedAt)}</td>
                    <td>{formatDateTime(ticket.expiresAt)}</td>
                    <td>{ticket.status === 'receipt_emis' ? 'Reçu émis' : ticket.status === 'expire' ? 'Expiré' : 'Ticket émis'}</td>
                    <td>{ticket.receiptCode ?? '—'}{ticket.pointLabel ? ` · ${ticket.pointLabel}` : ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </AdminCard>
    </div>
  )
}
