import { useEffect, useState } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { ArrowRight, FileText, LogOut } from 'lucide-react'

import { PortalFrame } from '@/components/PortalFrame'
import { MemberNetwork } from '@/components/MemberNetwork'
import { MemberWorkspace } from '@/components/MemberWorkspace'
import type { Member, PublicConfiguration } from '@/lib/member-schema'
import { acceptCurrentTerms, getMember, PortalError, signOut, submitApplication } from '@/lib/portal-api'

type OpenConfiguration = Extract<PublicConfiguration, { available: true }>
type MemberState =
  | { kind: 'loading' }
  | { kind: 'signed-out' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; member: Member }

const statusLabels = {
  soumise: 'Soumise',
  en_cours: 'En cours d’étude',
  acceptee: 'Acceptée',
  refusee: 'Non retenue',
}

function formatDate(value: string) {
  const date = new Date(value.length === 10 ? `${value}T12:00:00Z` : value)
  return new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long', timeZone: 'UTC' }).format(date)
}

function MemberContent({ configuration }: { configuration: OpenConfiguration }) {
  const navigate = useNavigate()
  const [state, setState] = useState<MemberState>({ kind: 'loading' })
  const [busy, setBusy] = useState(false)
  const [acceptedTerms, setAcceptedTerms] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const confirmation = new URLSearchParams(window.location.search).get('confirmation')

  useEffect(() => {
    let active = true
    getMember()
      .then((member) => {
        if (active) setState({ kind: 'ready', member })
      })
      .catch((failure: unknown) => {
        if (!active) return
        if (failure instanceof PortalError && failure.status === 401) {
          setState({ kind: 'signed-out' })
        } else {
          setState({
            kind: 'error',
            message: failure instanceof PortalError ? failure.message : 'Vos informations sont momentanément indisponibles.',
          })
        }
      })
    return () => { active = false }
  }, [])

  const refreshAfter = async (successMessage: string) => {
    try {
      setState({ kind: 'ready', member: await getMember() })
      setMessage(successMessage)
    } catch {
      setMessage(`${successMessage} Actualisez la page pour consulter les informations à jour.`)
    }
  }

  const submit = async () => {
    setError('')
    setMessage('')
    setBusy(true)
    try {
      await submitApplication()
      await refreshAfter('Votre candidature a été enregistrée.')
    } catch (failure) {
      setError(failure instanceof PortalError ? failure.message : 'Votre candidature n’a pas pu être enregistrée.')
    } finally {
      setBusy(false)
    }
  }

  const acceptTerms = async () => {
    if (!acceptedTerms) {
      setError('Acceptez les documents en vigueur pour continuer.')
      return
    }
    setError('')
    setMessage('')
    setBusy(true)
    try {
      await acceptCurrentTerms(configuration.termsVersion, configuration.privacyVersion)
      setAcceptedTerms(false)
      await refreshAfter('Votre accord a été enregistré.')
    } catch (failure) {
      setError(failure instanceof PortalError ? failure.message : 'Votre accord n’a pas pu être enregistré.')
    } finally {
      setBusy(false)
    }
  }

  const logout = async () => {
    setError('')
    setBusy(true)
    try {
      await signOut()
      await navigate({ to: '/connexion' })
    } catch (failure) {
      setError(failure instanceof PortalError ? failure.message : 'La déconnexion n’a pas pu être effectuée.')
      setBusy(false)
    }
  }

  if (state.kind === 'loading') {
    return <div className="portal-notice" role="status">Chargement de votre espace personnel…</div>
  }
  if (state.kind === 'signed-out') {
    return (
      <div className="portal-notice">
        <h2>Connectez-vous pour continuer</h2>
        <p>Votre espace personnel vous permet de déposer une candidature et d’en suivre le statut.</p>
        <div className="portal-notice__actions">
          <Link className="button button--primary" to="/connexion">Se connecter <ArrowRight size={16} aria-hidden="true" /></Link>
          <Link className="text-link" to="/inscription">Créer un compte</Link>
        </div>
      </div>
    )
  }
  if (state.kind === 'error') {
    return (
      <div className="portal-notice" role="alert">
        <h2>Impossible de charger votre espace</h2>
        <p>{state.message}</p>
        <button className="text-link" type="button" onClick={() => window.location.reload()}>Réessayer</button>
      </div>
    )
  }

  const { member } = state
  const profile = member.profile
  const rows = [
    ['Nom', `${profile.firstName} ${profile.lastName}`],
    ['Adresse électronique', member.email],
    ['Date de naissance', formatDate(profile.birthDate)],
    ['Pays', profile.country],
    ['Ville', profile.city],
    ['Téléphone', profile.phone],
  ]

  return (
    <div className="member-dashboard">
      <div className="member-dashboard__heading">
        <div>
          <p>Bienvenue,</p>
          <h2>{profile.firstName} {profile.lastName}</h2>
          <span>Identifiant HUMANET : <strong>{profile.humanetId}</strong></span>
        </div>
        <button className="member-logout" type="button" onClick={logout} disabled={busy}>
          <LogOut size={16} aria-hidden="true" /> Se déconnecter
        </button>
      </div>

      {error && <div className="portal-alert" role="alert">{error}</div>}
      {message && <div className="portal-feedback" role="status">{message}</div>}
      {confirmation === 'ok' && (
        <div className="portal-feedback" role="status">Votre adresse électronique est confirmée. Bienvenue dans votre espace.</div>
      )}

      {member.requiresUpdatedConsent && (
        <section className="member-section member-consent" aria-labelledby="updated-terms-title">
          <h3 id="updated-terms-title">Les documents ont été mis à jour</h3>
          <p>Prenez connaissance des documents en vigueur et confirmez votre accord avant toute nouvelle candidature.</p>
          <label>
            <input type="checkbox" checked={acceptedTerms} onChange={(event) => setAcceptedTerms(event.target.checked)} />
            <span>J’accepte les <a href={configuration.termsUrl} target="_blank" rel="noreferrer">conditions d’utilisation</a> et reconnais la <a href={configuration.privacyUrl} target="_blank" rel="noreferrer">politique de confidentialité</a>.</span>
          </label>
          <button className="button button--primary" type="button" disabled={busy} onClick={acceptTerms}>Enregistrer mon accord</button>
        </section>
      )}

      <section className="member-section" aria-labelledby="application-title">
        <div className="member-section__title">
          <FileText size={22} aria-hidden="true" />
          <div><h3 id="application-title">Ma candidature au PDHF</h3><p>Le dépôt ne vaut pas admission au programme.</p></div>
        </div>
        {member.application ? (
          <div className="application-status">
            <span>Statut</span>
            <strong>{statusLabels[member.application.status]}</strong>
            <p>Déposée le {formatDate(member.application.submittedAt)}. La fondation est responsable de l’étude de votre dossier.</p>
          </div>
        ) : (
          <div className="application-empty">
            <p>Vous n’avez pas encore déposé de candidature. Votre profil sera utilisé pour constituer votre dossier.</p>
            <button className="button button--primary" type="button" onClick={submit} disabled={busy || member.requiresUpdatedConsent}>
              {busy ? 'Enregistrement…' : 'Déposer ma candidature'} <ArrowRight size={16} aria-hidden="true" />
            </button>
          </div>
        )}
      </section>

      <section className="member-section" aria-labelledby="profile-title">
        <h3 id="profile-title">Mes informations</h3>
        <dl className="member-details">
          {rows.map(([label, value]) => (
            <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
          ))}
        </dl>
      </section>
      {!member.requiresUpdatedConsent && <MemberNetwork />}
      {!member.requiresUpdatedConsent && <MemberWorkspace />}
      <Link className="text-link" to="/program">Revoir le parcours PDHF <ArrowRight size={15} aria-hidden="true" /></Link>
    </div>
  )
}

function UnavailableSignOut() {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  const logout = async () => {
    setBusy(true)
    setError('')
    try {
      await signOut()
      setMessage('Votre session sur cet appareil a été déconnectée.')
    } catch (failure) {
      setError(failure instanceof PortalError ? failure.message : 'La déconnexion n’a pas pu être effectuée.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="portal-unavailable-action">
      {message ? <p role="status">{message}</p> : (
        <button className="text-link" type="button" disabled={busy} onClick={logout}>
          <LogOut size={16} aria-hidden="true" />
          {busy ? 'Déconnexion…' : 'Déconnecter une session existante'}
        </button>
      )}
      {error && <p className="portal-field__error" role="alert">{error}</p>}
    </div>
  )
}

export function MemberPage() {
  return (
    <PortalFrame
      title="Votre parcours commence ici."
      description="Consultez votre profil, votre candidature et les espaces auxquels vous êtes autorisé à accéder."
      unavailableAction={<UnavailableSignOut />}
    >
      {(configuration) => <MemberContent configuration={configuration} />}
    </PortalFrame>
  )
}
