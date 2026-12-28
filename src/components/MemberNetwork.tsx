import { useEffect, useState } from 'react'
import { Check, Copy, RotateCw } from 'lucide-react'

import { badgeCatalog, gradeLabels } from '@/data/badges'
import type { NetworkSnapshot } from '@/lib/network-schema'
import { getNetwork, PortalError } from '@/lib/portal-api'

type NetworkState =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; network: NetworkSnapshot }

export function MemberNetwork() {
  const [state, setState] = useState<NetworkState>({ kind: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    let active = true
    getNetwork()
      .then((network) => { if (active) setState({ kind: 'ready', network }) })
      .catch((failure: unknown) => {
        if (active) setState({
          kind: 'error',
          message: failure instanceof PortalError ? failure.message : 'Votre réseau est momentanément indisponible.',
        })
      })
    return () => { active = false }
  }, [attempt])

  const retry = () => {
    setState({ kind: 'loading' })
    setAttempt((value) => value + 1)
  }

  if (state.kind === 'loading') {
    return (
      <section className="member-section workspace">
        <p role="status">Chargement de votre réseau et de vos badges…</p>
      </section>
    )
  }
  if (state.kind === 'error') {
    return (
      <section className="member-section workspace">
        <div className="portal-alert" role="alert">
          <p>{state.message}</p>
          <button className="button button--primary" type="button" onClick={retry}>
            <RotateCw size={16} aria-hidden="true" /> Réessayer
          </button>
        </div>
      </section>
    )
  }

  const { network } = state
  const referralLink = `${window.location.origin}/inscription?parrain=${encodeURIComponent(network.referralCode)}`
  const earned = new Set(network.badges)

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(referralLink)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopied(false)
    }
  }

  return (
    <>
      <section className="member-section workspace" aria-labelledby="network-title">
        <div className="network-heading">
          <div>
            <h3 id="network-title">Mon réseau MLM</h3>
            <p>Suivez vos filleuls sur neuf générations, de +H1G à +H9G.</p>
          </div>
          <span className="network-grade">Grade : {gradeLabels[network.grade]}</span>
        </div>
        <div className="network-referral">
          <label htmlFor="referral-link">Mon lien de parrainage</label>
          <div className="network-referral__row">
            <input
              id="referral-link"
              readOnly
              value={referralLink}
              onFocus={(event) => event.currentTarget.select()}
            />
            <button className="button button--primary" type="button" onClick={() => { void copy() }}>
              {copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
              {copied ? 'Copié' : 'Copier'}
            </button>
          </div>
          <p>Code de parrainage : <strong>{network.referralCode}</strong></p>
          {network.sponsor
            ? <p>Mon parrain : <strong>{network.sponsor.firstName} {network.sponsor.lastName}</strong> ({network.sponsor.humanetId})</p>
            : <p>Aucun parrain enregistré pour ce compte.</p>}
          <p className="network-note">
            Le réseau compte les inscriptions sur neuf générations. Aucune commission ni paiement n’est calculé automatiquement.
          </p>
        </div>
        <div className="network-generations">
          {network.generations.map((generation) => (
            <details className="workspace-card" key={generation.generation}>
              <summary>
                +H{generation.generation}G · {generation.count} {generation.count > 1 ? 'membres' : 'membre'}
              </summary>
              {generation.members.length === 0 ? (
                <p>Aucun membre à cette génération.</p>
              ) : (
                <ul className="network-members">
                  {generation.members.map((member) => (
                    <li key={member.humanetId}>
                      <strong>{member.firstName} {member.lastName}</strong>
                      <span>{member.humanetId}</span>
                    </li>
                  ))}
                </ul>
              )}
            </details>
          ))}
        </div>
        <p>Total du réseau : <strong>{network.total}</strong> membre{network.total > 1 ? 's' : ''}.</p>
      </section>

      <section className="member-section workspace" aria-labelledby="badges-title">
        <h3 id="badges-title">Mes badges</h3>
        <p>Les badges récompensent votre parcours et vos accès. Ils sont attribués automatiquement selon vos données.</p>
        <ul className="badge-grid">
          {badgeCatalog.map((badge) => {
            const Icon = badge.icon
            const owned = earned.has(badge.id)
            return (
              <li key={badge.id} className={owned ? 'badge badge--earned' : 'badge'}>
                <span className="badge__icon"><Icon size={20} aria-hidden="true" /></span>
                <div>
                  <strong>{badge.label}</strong>
                  <p>{badge.description}</p>
                  <small>{owned ? 'Obtenu' : 'À débloquer'}</small>
                </div>
              </li>
            )
          })}
        </ul>
      </section>
    </>
  )
}
