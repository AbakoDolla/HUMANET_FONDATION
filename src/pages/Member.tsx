import { useEffect, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { ArrowRight, LogOut } from 'lucide-react'

import { MemberGenealogy } from '@/components/MemberGenealogy'
import { MemberNetwork } from '@/components/MemberNetwork'
import { DashboardHome } from '@/components/member/DashboardHome'
import { AssistanceView, BadgesView, CommunicationsView, EcosystemView } from '@/components/member/MemberExtras'
import { ProfileView, SettingsView } from '@/components/member/MemberProfile'
import { ProgressionView, TransactionsView } from '@/components/member/MemberProgression'
import { FormationsView, ProjectsView } from '@/components/member/MemberWorkspace'
import { MemberPortal } from '@/components/portals/MemberPortal'
import { usePortal } from '@/components/portal-context'
import { useSession } from '@/components/SessionProvider'
import { readMemberView, readPortalRoute, type MemberViewId, type PortalRoute } from '@/data/member-nav'
import type { Loadable, NetworkLoadable, RunWorkspaceCommand, WorkspaceLoadable } from '@/lib/member-format'
import type { Member, PublicConfiguration } from '@/lib/member-schema'
import {
  acceptCurrentTerms,
  getMember,
  getNetwork,
  getWorkspace,
  PortalError,
  signOut,
  submitApplication,
  updateWorkspace,
} from '@/lib/portal-api'

type OpenConfiguration = Extract<PublicConfiguration, { available: true }>
type MemberState = Loadable<Member> | { kind: 'signed-out' }

function MemberContent({ configuration }: { configuration: OpenConfiguration }) {
  const [memberState, setMemberState] = useState<MemberState>({ kind: 'loading' })
  const [networkState, setNetworkState] = useState<NetworkLoadable>({ kind: 'loading' })
  const [workspaceState, setWorkspaceState] = useState<WorkspaceLoadable>({ kind: 'loading' })
  const [reloadKey, setReloadKey] = useState(0)
  const [view, setView] = useState<MemberViewId>(() => readMemberView())
  const [portalRoute, setPortalRoute] = useState<PortalRoute | null>(() => readPortalRoute())
  const [busy, setBusy] = useState(false)
  const [acceptedTerms, setAcceptedTerms] = useState(false)
  const [applicationMessage, setApplicationMessage] = useState('')
  const [applicationError, setApplicationError] = useState('')
  const [consentError, setConsentError] = useState('')
  const [workspaceBusy, setWorkspaceBusy] = useState(false)
  const [workspaceMessage, setWorkspaceMessage] = useState('')
  const [workspaceError, setWorkspaceError] = useState('')
  const confirmation = new URLSearchParams(window.location.search).get('confirmation')

  useEffect(() => {
    const onHash = () => {
      setView(readMemberView())
      setPortalRoute(readPortalRoute())
      window.scrollTo({ top: 0 })
    }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  useEffect(() => {
    let active = true
    getMember()
      .then((member) => { if (active) setMemberState({ kind: 'ready', data: member }) })
      .catch((failure: unknown) => {
        if (!active) return
        if (failure instanceof PortalError && failure.status === 401) {
          setMemberState({ kind: 'signed-out' })
        } else {
          setMemberState({
            kind: 'error',
            message: failure instanceof PortalError ? failure.message : 'Vos informations sont momentanément indisponibles.',
          })
        }
      })
    return () => { active = false }
  }, [reloadKey])

  const member = memberState.kind === 'ready' ? memberState.data : null

  useEffect(() => {
    if (!member || member.requiresUpdatedConsent) return
    let active = true
    setNetworkState({ kind: 'loading' })
    setWorkspaceState({ kind: 'loading' })
    getNetwork()
      .then((data) => { if (active) setNetworkState({ kind: 'ready', data }) })
      .catch((failure: unknown) => {
        if (active) setNetworkState({
          kind: 'error',
          message: failure instanceof PortalError ? failure.message : 'Votre réseau est momentanément indisponible.',
        })
      })
    getWorkspace()
      .then((data) => { if (active) setWorkspaceState({ kind: 'ready', data }) })
      .catch((failure: unknown) => {
        if (active) setWorkspaceState({
          kind: 'error',
          message: failure instanceof PortalError ? failure.message : 'Votre espace est momentanément indisponible.',
        })
      })
    return () => { active = false }
  }, [member, reloadKey])

  const retry = () => setReloadKey((value) => value + 1)

  const refreshMember = async () => {
    try {
      setMemberState({ kind: 'ready', data: await getMember() })
    } catch {
      setReloadKey((value) => value + 1)
    }
  }

  const submit = async () => {
    setApplicationError('')
    setApplicationMessage('')
    setBusy(true)
    try {
      await submitApplication()
      await refreshMember()
      if (workspaceState.kind === 'ready') {
        try { setWorkspaceState({ kind: 'ready', data: await getWorkspace() }) } catch { /* l’actualisation de l’espace se fera au rechargement */ }
      }
      setApplicationMessage('Votre candidature a été enregistrée.')
    } catch (failure) {
      setApplicationError(failure instanceof PortalError ? failure.message : 'Votre candidature n’a pas pu être enregistrée.')
    } finally {
      setBusy(false)
    }
  }

  const acceptTerms = async () => {
    if (!acceptedTerms) {
      setConsentError('Acceptez les documents en vigueur pour continuer.')
      return
    }
    setConsentError('')
    setBusy(true)
    try {
      await acceptCurrentTerms(configuration.termsVersion, configuration.privacyVersion)
      setAcceptedTerms(false)
      await refreshMember()
    } catch (failure) {
      setConsentError(failure instanceof PortalError ? failure.message : 'Votre accord n’a pas pu être enregistré.')
    } finally {
      setBusy(false)
    }
  }

  const runWorkspace: RunWorkspaceCommand = async (command) => {
    if (workspaceBusy) return false
    setWorkspaceBusy(true)
    setWorkspaceMessage('')
    setWorkspaceError('')
    try {
      await updateWorkspace(command)
    } catch (failure) {
      setWorkspaceError(failure instanceof PortalError ? failure.message : 'La modification n’a pas pu être enregistrée.')
      setWorkspaceBusy(false)
      return false
    }
    try {
      setWorkspaceState({ kind: 'ready', data: await getWorkspace() })
      setWorkspaceMessage('La modification a été enregistrée.')
    } catch {
      setWorkspaceState({
        kind: 'error',
        message: 'La modification a été enregistrée, mais les informations n’ont pas pu être actualisées. Rechargez la page.',
      })
    } finally {
      setWorkspaceBusy(false)
    }
    return true
  }

  if (memberState.kind === 'loading') {
    return (
      <div className="m-page">
        <div className="m-card m-state m-state--skeleton" role="status">
          <span className="m-skeleton m-skeleton--title" />
          <span className="m-skeleton" />
          <span className="m-skeleton m-skeleton--short" />
          <span className="sr-only">Chargement de votre espace personnel…</span>
        </div>
      </div>
    )
  }
  if (memberState.kind === 'signed-out') {
    return (
      <div className="m-page">
        <div className="m-card m-state">
          <h1>Connectez-vous pour continuer</h1>
          <p>Votre espace personnel vous permet de suivre votre candidature, votre réseau et vos formations.</p>
          <div className="portal-notice__actions">
            <Link className="button button--primary" to="/connexion">Se connecter <ArrowRight size={16} aria-hidden="true" /></Link>
            <Link className="text-link" to="/inscription">Créer un compte</Link>
          </div>
        </div>
      </div>
    )
  }
  if (memberState.kind === 'error') {
    return (
      <div className="m-page">
        <div className="m-card m-state" role="alert">
          <h1>Impossible de charger votre espace</h1>
          <p>{memberState.message}</p>
          <button className="button button--primary" type="button" onClick={retry}>Réessayer</button>
        </div>
      </div>
    )
  }

  if (memberState.data.requiresUpdatedConsent) {
    return (
      <div className="m-page">
        <div className="m-card m-consent">
          <span className="m-eyebrow">Documents légaux</span>
          <h1>Les documents ont été mis à jour</h1>
          <p>Prenez connaissance des documents en vigueur et confirmez votre accord avant de continuer.</p>
          {consentError && <div className="portal-alert" role="alert">{consentError}</div>}
          <label>
            <input type="checkbox" checked={acceptedTerms} onChange={(event) => setAcceptedTerms(event.target.checked)} />
            <span>J’accepte les <a href={configuration.termsUrl} target="_blank" rel="noreferrer">conditions d’utilisation</a> et reconnais la <a href={configuration.privacyUrl} target="_blank" rel="noreferrer">politique de confidentialité</a>.</span>
          </label>
          <button className="button button--primary" type="button" disabled={busy} onClick={() => { void acceptTerms() }}>
            {busy ? 'Enregistrement…' : 'Enregistrer mon accord'}
          </button>
        </div>
      </div>
    )
  }

  const currentMember = memberState.data

  if (portalRoute) {
    return (
      <MemberPortal
        slug={portalRoute.slug}
        section={portalRoute.section}
        member={currentMember}
        network={networkState}
        workspace={workspaceState}
        busy={workspaceBusy}
        message={workspaceMessage}
        error={workspaceError}
        run={runWorkspace}
        onUpdated={(updated) => setMemberState({ kind: 'ready', data: updated })}
        onRetry={retry}
      />
    )
  }

  if (view === 'profil') return (
    <ProfileView
      member={currentMember}
      network={networkState}
      onUpdated={(updated) => setMemberState({ kind: 'ready', data: updated })}
    />
  )
  if (view === 'progression') {
    return (
      <ProgressionView
        member={currentMember}
        network={networkState}
        workspace={workspaceState}
        busy={workspaceBusy}
        message={workspaceMessage}
        error={workspaceError}
        run={runWorkspace}
        onRetry={retry}
      />
    )
  }
  if (view === 'reseau') return <MemberNetwork networkState={networkState} onRetry={retry} />
  if (view === 'genealogie') return <MemberGenealogy />
  if (view === 'badges') return <BadgesView network={networkState} workspace={workspaceState} />
  if (view === 'formations') return <FormationsView workspace={workspaceState} member={currentMember} />
  if (view === 'projets') {
    return (
      <ProjectsView
        workspace={workspaceState}
        busy={workspaceBusy}
        message={workspaceMessage}
        error={workspaceError}
        run={runWorkspace}
      />
    )
  }
  if (view === 'ecosysteme') return <EcosystemView workspace={workspaceState} />
  if (view === 'communications') return <CommunicationsView workspace={workspaceState} />
  if (view === 'transactions') return <TransactionsView />
  if (view === 'parametres') return <SettingsView member={currentMember} network={networkState} onUpdated={(updated) => setMemberState({ kind: 'ready', data: updated })} />
  if (view === 'assistance') return <AssistanceView />

  return (
    <DashboardHome
      member={currentMember}
      network={networkState}
      workspace={workspaceState}
      busy={busy}
      error={applicationError}
      message={applicationMessage}
      confirmation={confirmation}
      onSubmitApplication={() => { void submit() }}
      onRetry={retry}
    />
  )
}

function UnavailableSignOut() {
  const { markSignedOut } = useSession()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  const logout = async () => {
    setBusy(true)
    setError('')
    try {
      await signOut()
      markSignedOut()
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
        <button className="text-link" type="button" disabled={busy} onClick={() => { void logout() }}>
          <LogOut size={16} aria-hidden="true" />
          {busy ? 'Déconnexion…' : 'Déconnecter une session existante'}
        </button>
      )}
      {error && <p className="portal-field__error" role="alert">{error}</p>}
    </div>
  )
}

export function MemberPage() {
  const portal = usePortal()

  if (portal.loading) {
    return <div className="member-app__notice" role="status">Vérification de la disponibilité du service…</div>
  }
  if (!portal.configuration.available) {
    return (
      <div className="member-app__notice">
        <h1>{portal.configuration.reason === 'closed' ? 'Le service membre n’est pas encore ouvert' : 'Le service est momentanément indisponible'}</h1>
        <p>
          {portal.configuration.reason === 'closed'
            ? 'Les inscriptions ouvriront une fois le service sécurisé et les documents nécessaires validés. Aucune information n’est demandée pour le moment.'
            : 'Veuillez réessayer plus tard. Aucune information ne vous est demandée tant que le service est indisponible.'}
        </p>
        <UnavailableSignOut />
      </div>
    )
  }
  return <MemberContent configuration={portal.configuration} />
}
