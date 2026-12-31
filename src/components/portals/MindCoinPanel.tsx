import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Coins, KeyRound, RefreshCw, ReceiptText, ShieldCheck, Timer, Ticket } from 'lucide-react'

import { MindCoinDirectionChart, MindCoinLotsChart } from '@/components/portals/HtradeCharts'
import { PortalEmpty, PortalNotice, PortalPageHead, PortalStat } from '@/components/portals/PortalKit'
import { formatDateTime, type Loadable } from '@/lib/member-format'
import {
  mindcoinDirectionLabels,
  mindcoinLotStatusLabels,
  mindcoinTierLabels,
  mindcoinTierNotes,
  mindcoinTiers,
  type MindcoinLot,
  type MindcoinSnapshot,
  type MindcoinTicket,
  type MindcoinTier,
} from '@/lib/mindcoin-schema'
import {
  confirmMindcoinCashout,
  getMindcoin,
  PortalError,
  requestMindcoinTicket,
} from '@/lib/portal-api'
import type { PortalConfig } from '@/data/portals'

function formatUnits(value: number) {
  return new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 }).format(value)
}

function formatUsd(value: number) {
  return `${formatUnits(value)} $`
}

function formatHours(value: number) {
  return `${formatUnits(value)} h`
}

function useMindcoin() {
  const [state, setState] = useState<Loadable<MindcoinSnapshot>>({ kind: 'loading' })
  const reload = useCallback(async () => {
    try {
      setState({ kind: 'ready', data: await getMindcoin() })
    } catch (failure) {
      setState({
        kind: 'error',
        message: failure instanceof PortalError ? failure.message : 'Vos informations MindCoin sont momentanément indisponibles.',
      })
    }
  }, [])
  useEffect(() => {
    let active = true
    getMindcoin()
      .then((data) => { if (active) setState({ kind: 'ready', data }) })
      .catch((failure: unknown) => {
        if (active) {
          setState({
            kind: 'error',
            message: failure instanceof PortalError ? failure.message : 'Vos informations MindCoin sont momentanément indisponibles.',
          })
        }
      })
    return () => { active = false }
  }, [])
  return { state, reload }
}

function CoinBadge({ tier }: { tier: MindcoinTier }) {
  return (
    <span className={`mc-coin mc-coin--${tier}`} aria-hidden="true">
      <span>iC</span>
    </span>
  )
}

function LotStatus({ lot }: { lot: MindcoinLot }) {
  return <span className={`mc-status mc-status--${lot.status}`}>{mindcoinLotStatusLabels[lot.status]}</span>
}

export function MindCoinPanel({ portal }: { portal: PortalConfig }) {
  const { state, reload } = useMindcoin()
  const [password, setPassword] = useState('')
  const [ticketCode, setTicketCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [receipt, setReceipt] = useState<MindcoinTicket | null>(null)

  const snapshot = state.kind === 'ready' ? state.data : null

  const issueTicket = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    setMessage('')
    setReceipt(null)
    try {
      const ticket = await requestMindcoinTicket({ password })
      setPassword('')
      setTicketCode('')
      setMessage(`Ticket ${ticket.ticketCode} émis. Il expire le ${formatDateTime(ticket.expiresAt)}.`)
      await reload()
    } catch (failure) {
      setError(failure instanceof PortalError ? failure.message : 'Le ticket n’a pas pu être émis.')
    }
    setBusy(false)
  }

  const confirmTicket = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (busy || !snapshot?.activeTicket) return
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const confirmed = await confirmMindcoinCashout({
        ticketId: snapshot.activeTicket.id,
        ticketCode,
        password,
      })
      setReceipt(confirmed)
      setPassword('')
      setTicketCode('')
      setMessage(`Reçu ${confirmed.receiptCode ?? ''} émis. Présentez-le au point de retrait FRT indiqué.`)
      await reload()
    } catch (failure) {
      setError(failure instanceof PortalError ? failure.message : 'Le reçu n’a pas pu être émis.')
    }
    setBusy(false)
  }

  return (
    <>
      <PortalPageHead
        portal={portal}
        label="MindCoin / iC"
        title="Gains MindCoin (iC)"
        description="Monnaie temporelle interne : 1 iC = 1 $ = 1 h. Suivez vos gains, leur évaporation et demandez votre décaissement en deux étapes."
        actions={(
          <button className="portal-btn portal-btn--ghost" type="button" onClick={() => { void reload() }} disabled={busy}>
            <RefreshCw size={14} aria-hidden="true" /> Actualiser
          </button>
        )}
      />

      <PortalNotice tone="warning" title="Unité interne, pas un moyen de paiement en ligne">
        <p>
          MindCoin est une unité temporelle interne de suivi. Aucun paiement en ligne n’est connecté. Les lots sont
          enregistrés par l’administration après une opération LIFEBANK confirmée. Le décaissement produit un ticket,
          puis un reçu à présenter à un point de retrait FRT. La remise des fonds se fait hors plateforme.
        </p>
      </PortalNotice>

      {error && <div className="portal-alert" role="alert">{error}</div>}
      {message && <p className="portal-done" role="status">{message}</p>}
      {state.kind === 'loading' && <div className="portal-loading" role="status">Chargement de vos gains MindCoin…</div>}
      {state.kind === 'error' && <div className="portal-alert" role="alert">{state.message}</div>}

      {receipt && receipt.point && (
        <section className="portal-panel mc-receipt" aria-label="Reçu de décaissement">
          <div className="portal-panel__head">
            <div>
              <span className="portal-eyebrow">Reçu émis</span>
              <h2>Reçu {receipt.receiptCode}</h2>
            </div>
            <ReceiptText size={20} aria-hidden="true" />
          </div>
          <p className="portal-muted">
            Montant verrouillé : <strong>{formatUnits(receipt.amountUnits)} iC</strong> = {formatUsd(receipt.amountUsd)}.
            Émis le {receipt.confirmedAt ? formatDateTime(receipt.confirmedAt) : '—'}.
          </p>
          <div className="mc-point">
            <strong>Point de retrait FRT : {receipt.point.label}</strong>
            <span>{receipt.point.address}</span>
            <span>{receipt.point.city}, {receipt.point.country}</span>
            <span>Contact : {receipt.point.contact}</span>
            {receipt.point.hours && <span>Horaires : {receipt.point.hours}</span>}
          </div>
          <p className="portal-muted">
            Ce reçu confirme le montant à décaisser. Il n’est valable qu’au point FRT indiqué, sous réserve de
            vérification de votre identité sur place.
          </p>
        </section>
      )}

      {snapshot && (
        <>
          <div className="portal-stats">
            <PortalStat icon={Coins} label="Solde MindCoin" value={`${formatUnits(snapshot.availableUnits)} iC`} note={`Disponible au décaissement · ${formatUsd(snapshot.availableUsd)}`} />
            <PortalStat icon={ShieldCheck} label="Gains (commissions)" value={`${formatUnits(snapshot.commissionUnits)} iC`} note={`${formatUsd(snapshot.commissionUnits)} · ${formatHours(snapshot.commissionUnits)}`} />
            <PortalStat icon={Timer} label="Unités achetées" value={`${formatUnits(snapshot.purchaseUnits)} iC`} note={`${formatUsd(snapshot.purchaseUnits)} · ${formatHours(snapshot.purchaseUnits)}`} />
            <PortalStat icon={Ticket} label="Total restant" value={`${formatUnits(snapshot.grossUnits)} iC`} note={`Sur tous les lots actifs · ${formatUsd(snapshot.grossUsd)}`} />
          </div>

          <section className="portal-panel">
            <div className="portal-panel__head">
              <div>
                <span className="portal-eyebrow">Graphiques</span>
                <h2>Répartition des gains MindCoin</h2>
              </div>
              <Coins size={18} aria-hidden="true" />
            </div>
            <p className="portal-muted">
              Source : vos lots MindCoin enregistrés · Période : situation actuelle · Unité : iC (1 iC = 1 $ = 1 h).
            </p>
            {snapshot.lots.length === 0 ? (
              <PortalEmpty icon={Coins} title="Aucun graphique MindCoin">
                <p>
                  Les unités restantes par origine et par lot apparaîtront ici après le crédit d’un lot par
                  l’administration, sur opération LIFEBANK confirmée.
                </p>
              </PortalEmpty>
            ) : (
              <>
                <MindCoinDirectionChart snapshot={snapshot} />
                <MindCoinLotsChart lots={snapshot.lots} />
              </>
            )}
          </section>

          <section className="portal-panel">
            <div className="portal-panel__head">
              <div>
                <span className="portal-eyebrow">Règles MindCoin</span>
                <h2>Deux sens et quatre paliers</h2>
              </div>
              <Coins size={18} aria-hidden="true" />
            </div>
            <div className="mc-direction-grid">
              <div className="mc-direction">
                <strong>1er sens · Paiement à LIFEBANK</strong>
                <p>Pour un service (tranche de formation, etc.). Le MindCoin Classique peut être multiplié par l’acheteur : par exemple 24 iC pour 24 $ pendant 24 h.</p>
              </div>
              <div className="mc-direction">
                <strong>2ème sens · LIFEBANK vous paie</strong>
                <p>Commission uniquement en MindCoin Classique : 1 iC = 1 $ = 1 h. Exemple : 250 iC valent 250 $ pendant 250 h. La valeur diminue avec le temps écoulé.</p>
              </div>
            </div>
            <div className="mc-tier-grid">
              {mindcoinTiers.map((tier) => (
                <article className={`mc-tier mc-tier--${tier}`} key={tier}>
                  <CoinBadge tier={tier} />
                  <div>
                    <strong>{mindcoinTierLabels[tier]}</strong>
                    <small>{mindcoinTierNotes[tier]}</small>
                  </div>
                </article>
              ))}
            </div>
          </section>

          <section className="portal-panel">
            <div className="portal-panel__head">
              <div>
                <span className="portal-eyebrow">Décaissement sécurisé</span>
                <h2>Deux étapes : ticket puis reçu</h2>
              </div>
              <KeyRound size={18} aria-hidden="true" />
            </div>
            <ol className="mc-steps">
              <li><strong>Action 1 · Recevoir le ticket</strong><span>Votre mot de passe est vérifié. Le solde disponible est verrouillé pendant 15 minutes dans un ticket à code unique.</span></li>
              <li><strong>Action 2 · Recevoir le reçu</strong><span>Saisissez le code du ticket et votre mot de passe. Un reçu est émis avec les coordonnées du point de retrait FRT à aller voir.</span></li>
            </ol>

            {snapshot.activeTicket ? (
              <div className="mc-ticket">
                <div className="mc-ticket__head">
                  <div>
                    <span className="portal-eyebrow">Ticket en cours</span>
                    <h3>Ticket {snapshot.activeTicket.ticketCode}</h3>
                  </div>
                  <span className="portal-tag">Expire le {formatDateTime(snapshot.activeTicket.expiresAt)}</span>
                </div>
                <p className="portal-muted">
                  Montant verrouillé : <strong>{formatUnits(snapshot.activeTicket.amountUnits)} iC</strong> ={' '}
                  {formatUsd(snapshot.activeTicket.amountUsd)}. Aucun autre ticket ne peut être émis avant son
                  utilisation ou son expiration.
                </p>
                <form className="portal-form" onSubmit={(event) => { void confirmTicket(event) }}>
                  <label>
                    Code du ticket
                    <input
                      type="text"
                      value={ticketCode}
                      onChange={(event) => setTicketCode(event.target.value.toUpperCase())}
                      placeholder="IC-XXXXXXXXXX"
                      autoComplete="off"
                      maxLength={24}
                      required
                      disabled={busy}
                    />
                  </label>
                  <label>
                    Mot de passe du compte
                    <input
                      type="password"
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      autoComplete="current-password"
                      maxLength={200}
                      required
                      disabled={busy}
                    />
                  </label>
                  <button className="portal-btn" type="submit" disabled={busy}>
                    {busy ? 'Vérification…' : 'Confirmer et recevoir le reçu'} <ReceiptText size={14} aria-hidden="true" />
                  </button>
                </form>
              </div>
            ) : snapshot.availableUnits > 0 ? (
              <form className="portal-form" onSubmit={(event) => { void issueTicket(event) }}>
                <label>
                  Mot de passe du compte (vérification de sécurité)
                  <input
                    type="password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    autoComplete="current-password"
                    maxLength={200}
                    required
                    disabled={busy}
                  />
                </label>
                <button className="portal-btn" type="submit" disabled={busy}>
                  {busy ? 'Vérification…' : 'Action 1 · Recevoir le ticket'} <Ticket size={14} aria-hidden="true" />
                </button>
              </form>
            ) : (
              <PortalEmpty icon={Coins} title="Aucun solde disponible au décaissement">
                <p>
                  Les gains MindCoin enregistrés pour votre compte et encore valables apparaîtront ici. Un lot non
                  décaissé s’épuise au bout de la durée associée à ses unités.
                </p>
              </PortalEmpty>
            )}
            <p className="portal-hint">
              Mesures de sécurité : origine de requête vérifiée, session membre obligatoire, mot de passe redemandé à
              chaque action, code de ticket à usage unique, expiration en 15 minutes, nombre de demandes limité et
              journal d’audit.
            </p>
          </section>

          <section className="portal-panel">
            <div className="portal-panel__head">
              <div>
                <span className="portal-eyebrow">Historique</span>
                <h2>Lots MindCoin ({snapshot.lots.length})</h2>
              </div>
              <Timer size={18} aria-hidden="true" />
            </div>
            {snapshot.lots.length === 0 ? (
              <PortalEmpty icon={Coins} title="Aucun lot MindCoin enregistré">
                <p>
                  Aucun paiement LIFEBANK ni aucune commission n’est encore enregistré pour votre compte. Les lots
                  sont ajoutés par l’administration après une opération confirmée.
                </p>
              </PortalEmpty>
            ) : (
              <div className="portal-table-wrap">
                <table className="portal-table mc-lots">
                  <thead>
                    <tr>
                      <th>Origine</th>
                      <th>Palier</th>
                      <th>Unités initiales</th>
                      <th>Restant</th>
                      <th>Durée associée</th>
                      <th>Début</th>
                      <th>Fin</th>
                      <th>Statut</th>
                    </tr>
                  </thead>
                  <tbody>
                    {snapshot.lots.map((lot) => (
                      <tr key={lot.id}>
                        <td>
                          <strong>{mindcoinDirectionLabels[lot.direction]}</strong>
                          <small>{lot.serviceLabel} · Réf. {lot.reference}</small>
                        </td>
                        <td><CoinBadge tier={lot.tier} /> {mindcoinTierLabels[lot.tier]}</td>
                        <td>{formatUnits(lot.units)} iC<br /><small>{formatUsd(lot.units)}</small></td>
                        <td><strong>{formatUnits(lot.remainingUnits)} iC</strong><br /><small>{formatUsd(lot.remainingUnits)}</small></td>
                        <td>{formatHours(lot.durationHours)}</td>
                        <td>{formatDateTime(lot.startsAt)}</td>
                        <td>{formatDateTime(lot.expiresAt)}</td>
                        <td><LotStatus lot={lot} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="portal-panel">
            <div className="portal-panel__head">
              <div>
                <span className="portal-eyebrow">Justificatifs</span>
                <h2>Tickets et reçus ({snapshot.tickets.length})</h2>
              </div>
              <ReceiptText size={18} aria-hidden="true" />
            </div>
            {snapshot.tickets.length === 0 ? (
              <PortalEmpty icon={ReceiptText} title="Aucun décaissement">
                <p>Vos tickets et reçus apparaîtront ici après votre première demande de décaissement.</p>
              </PortalEmpty>
            ) : (
              <ul className="mc-history">
                {snapshot.tickets.map((ticket) => (
                  <li key={ticket.id}>
                    <div className="mc-history__head">
                      <div>
                        <span className="portal-tag">
                          {ticket.status === 'receipt_emis' ? 'Reçu émis' : ticket.status === 'expire' ? 'Expiré' : 'Ticket émis'}
                        </span>
                        <strong>
                          {ticket.status === 'receipt_emis' ? `Reçu ${ticket.receiptCode}` : `Ticket ${ticket.ticketCode}`}
                        </strong>
                      </div>
                      <small className="portal-muted">{formatDateTime(ticket.issuedAt)}</small>
                    </div>
                    <p className="portal-muted">
                      {formatUnits(ticket.amountUnits)} iC = {formatUsd(ticket.amountUsd)}
                      {ticket.confirmedAt ? ` · Confirmé le ${formatDateTime(ticket.confirmedAt)}` : ''}
                    </p>
                    {ticket.point && (
                      <div className="mc-point mc-point--compact">
                        <strong>{ticket.point.label}</strong>
                        <span>{ticket.point.address}, {ticket.point.city}, {ticket.point.country}</span>
                        <span>Contact : {ticket.point.contact}</span>
                        {ticket.point.hours && <span>Horaires : {ticket.point.hours}</span>}
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </>
  )
}
