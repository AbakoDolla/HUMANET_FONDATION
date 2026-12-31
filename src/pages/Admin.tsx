import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ArrowRight, Lock, LogOut, ShieldCheck } from 'lucide-react'

import { AdminShell } from '@/components/AdminShell'
import { LanguageSwitcher } from '@/components/LanguageSwitcher'
import { AdminDashboardView, AdminActivityView, AdminAnalyticsView } from '@/components/admin/AdminDashboard'
import { AdminAiView, AdminFinanceView, AdminReportsView } from '@/components/admin/AdminIntelligence'
import { AdminEcosystemView, AdminProjectsView } from '@/components/admin/AdminOperations'
import { AdminFormationsWorkspace } from '@/components/admin/AdminLmsManager'
import { AdminMindcoinView } from '@/components/admin/AdminMindcoin'
import { AdminNetworkManagerView } from '@/components/admin/AdminNetworkManager'
import { AdminApplicationsView, AdminMembersView, AdminPdhfView } from '@/components/admin/AdminPeople'
import { AdminAdminsView, AdminAuditView, AdminSecurityView, AdminSettingsView } from '@/components/admin/AdminSecurity'
import { AdminEmpty } from '@/components/admin/admin-ui'
import { useSession } from '@/components/SessionProvider'
import { adminViewPermissions, readAdminView, type AdminViewId } from '@/data/admin-nav'
import type { AdminCommand, AdminSnapshot } from '@/lib/admin-schema'
import { closeAdminSession, getAdminNetwork, getAdminSnapshot, getLmsAdmin, openAdminSession, runAdminCommand, runAdminKycCommand, runLmsAdminCommand, uploadAdminProfilePhoto } from '@/lib/admin-api'
import type { AdminNetworkSnapshot } from '@/lib/genealogy-schema'
import type { AdminKycCommand } from '@/lib/kyc-schema'
import type { LmsAdminCommand, LmsAdminSnapshot } from '@/lib/lms-schema'
import { PortalError, signIn, signOut } from '@/lib/portal-api'

type Phase = 'loading' | 'login' | 'denied' | 'ready' | 'error'

function AdminGate({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <div className="admin-app admin-app--gate">
      <div className="admin-gate-lang"><LanguageSwitcher /></div>
      {children}
    </div>
  )
}

function AdminLogin({
  onSubmit, busy, error,
}: {
  onSubmit: (email: string, password: string) => void
  busy: boolean
  error: string
}) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (busy) return
    onSubmit(email.trim(), password)
  }

  return (
    <AdminGate>
      <div className="admin-gate-card">
        <div className="admin-gate-brand">
          <img src="/assets/logos/humanet.png" alt="Logo HUMANET FOUNDATION" width="72" height="54" />
          <div>
            <strong>HUMANET</strong>
            <small>FOUNDATION</small>
          </div>
        </div>
        <span className="admin-gate-badge"><ShieldCheck size={13} aria-hidden="true" /> Accès privé</span>
        <h1>HUMANET CONTROL</h1>
        <p className="admin-gate-sub">Administration Center</p>
        <p className="admin-gate-text">Connectez-vous avec un compte disposant d’un rôle d’administration. Les tentatives d’accès sont journalisées.</p>
        {error && <div className="ad-error-banner" role="alert">{error}</div>}
        <form className="ad-form" onSubmit={submit} noValidate>
          <label className="ad-field">
            <span>Adresse électronique</span>
            <input
              className="ad-input"
              type="email"
              autoComplete="username"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />
          </label>
          <label className="ad-field">
            <span>Mot de passe</span>
            <input
              className="ad-input"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
          </label>
          <button className="ad-btn ad-btn--primary ad-btn--block" type="submit" disabled={busy || !email.trim() || !password}>
            {busy ? 'Vérification…' : 'Ouvrir la session administrateur'} <ArrowRight size={16} aria-hidden="true" />
          </button>
        </form>
        <p className="admin-gate-foot">Espace réservé. Aucun lien public ne mène à cette page.</p>
        <a className="ad-link" href="/">Retour au site public</a>
      </div>
    </AdminGate>
  )
}

export function AdminPage() {
  const { markSignedIn, markSignedOut } = useSession()
  const [phase, setPhase] = useState<Phase>('loading')
  const [snapshot, setSnapshot] = useState<AdminSnapshot | null>(null)
  const [networkSnapshot, setNetworkSnapshot] = useState<AdminNetworkSnapshot | null>(null)
  const [networkLoading, setNetworkLoading] = useState(false)
  const [networkError, setNetworkError] = useState('')
  const [networkReload, setNetworkReload] = useState(0)
  const [lmsSnapshot, setLmsSnapshot] = useState<LmsAdminSnapshot | null>(null)
  const [lmsLoading, setLmsLoading] = useState(false)
  const [lmsError, setLmsError] = useState('')
  const [lmsReload, setLmsReload] = useState(0)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [logoutBusy, setLogoutBusy] = useState(false)
  const [loginBusy, setLoginBusy] = useState(false)
  const [loginError, setLoginError] = useState('')
  const [view, setView] = useState<AdminViewId>(() => readAdminView())
  const [reportDays, setReportDays] = useState(30)
  const booted = useRef(false)

  const enter = async () => {
    setError('')
    try {
      const next = await getAdminSnapshot()
      setSnapshot(next)
      setPhase('ready')
      return
    } catch (failure) {
      if (!(failure instanceof PortalError) || (failure.status !== 401 && failure.status !== 403)) {
        setError(failure instanceof PortalError ? failure.message : 'Le service administrateur est momentanément indisponible.')
        setPhase('error')
        return
      }
    }
    try {
      await openAdminSession()
      const next = await getAdminSnapshot()
      setSnapshot(next)
      setPhase('ready')
    } catch (failure) {
      if (failure instanceof PortalError && failure.status === 401) {
        setPhase('login')
      } else if (failure instanceof PortalError && failure.status === 403) {
        setPhase('denied')
      } else {
        setError(failure instanceof PortalError ? failure.message : 'Le service administrateur est momentanément indisponible.')
        setPhase('error')
      }
    }
  }

  useEffect(() => {
    if (booted.current) return
    booted.current = true
    void enter()
  }, [])

  useEffect(() => {
    const onHash = () => {
      setView(readAdminView())
      window.scrollTo({ top: 0 })
    }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  const adminId = snapshot?.admin.userId ?? null
  const hasNetworkAccess = snapshot?.admin.permissions.includes('network.view') ?? false
  const hasLmsAccess = snapshot?.admin.permissions.includes('formations.view') ?? false

  useEffect(() => {
    if (!adminId || !hasLmsAccess) {
      setLmsSnapshot(null)
      setLmsLoading(false)
      setLmsError('')
      return
    }
    let active = true
    setLmsLoading(true)
    setLmsError('')
    getLmsAdmin()
      .then((data) => { if (active) setLmsSnapshot(data) })
      .catch((failure: unknown) => {
        if (!active) return
        setLmsSnapshot(null)
        setLmsError(failure instanceof PortalError ? failure.message : 'Les informations de formation sont momentanément indisponibles.')
      })
      .finally(() => { if (active) setLmsLoading(false) })
    return () => { active = false }
  }, [adminId, hasLmsAccess, lmsReload])

  useEffect(() => {
    if (!adminId || !hasNetworkAccess) {
      setNetworkSnapshot(null)
      setNetworkLoading(false)
      setNetworkError('')
      return
    }
    let active = true
    setNetworkLoading(true)
    setNetworkError('')
    getAdminNetwork()
      .then((data) => { if (active) setNetworkSnapshot(data) })
      .catch((failure: unknown) => {
        if (!active) return
        setNetworkSnapshot(null)
        setNetworkError(failure instanceof PortalError ? failure.message : 'Les informations réseau sont momentanément indisponibles.')
      })
      .finally(() => { if (active) setNetworkLoading(false) })
    return () => { active = false }
  }, [adminId, hasNetworkAccess, networkReload])

  const submitLogin = async (email: string, password: string) => {
    setLoginError('')
    if (!email || !password) {
      setLoginError('Indiquez votre adresse électronique et votre mot de passe.')
      return
    }
    setLoginBusy(true)
    try {
      await signIn(email, password)
      markSignedIn()
      await openAdminSession()
      const next = await getAdminSnapshot()
      setSnapshot(next)
      setPhase('ready')
    } catch (failure) {
      if (failure instanceof PortalError && failure.status === 403) {
        setPhase('denied')
      } else {
        setLoginError(failure instanceof PortalError ? failure.message : 'La connexion a échoué. Réessayez.')
      }
    } finally {
      setLoginBusy(false)
    }
  }

  const logout = async () => {
    setLogoutBusy(true)
    try {
      await closeAdminSession()
    } catch {
      // La déconnexion Supabase est tentée même si la fermeture de session admin échoue.
    }
    try {
      await signOut()
    } catch {
      // L'état local est réinitialisé dans tous les cas.
    }
    markSignedOut()
    setSnapshot(null)
    setNetworkSnapshot(null)
    setNetworkError('')
    setLmsSnapshot(null)
    setLmsError('')
    setMessage('')
    setError('')
    setLoginError('')
    setPhase('login')
    setLogoutBusy(false)
  }

  const runLms = async (command: LmsAdminCommand): Promise<boolean> => {
    if (busy || !snapshot) return false
    setBusy(true)
    setMessage('')
    setError('')
    try {
      await runLmsAdminCommand(command)
    } catch (failure) {
      if (failure instanceof PortalError && failure.status === 401) {
        setSnapshot(null)
        setPhase('login')
        setLoginError(failure.message)
      } else {
        setError(failure instanceof PortalError ? failure.message : 'La modification n’a pas pu être enregistrée.')
      }
      setBusy(false)
      return false
    }
    try {
      const next = await getLmsAdmin()
      setLmsSnapshot(next)
      setMessage('La modification a été enregistrée.')
    } catch {
      setError('La modification a été enregistrée, mais les formations n’ont pas pu être actualisées. Rechargez la page.')
    }
    setBusy(false)
    return true
  }

  const runKyc = async (command: AdminKycCommand): Promise<boolean> => {
    if (busy || !snapshot) return false
    setBusy(true)
    setMessage('')
    setError('')
    try {
      await runAdminKycCommand(command)
    } catch (failure) {
      if (failure instanceof PortalError && failure.status === 401) {
        setSnapshot(null)
        setPhase('login')
        setLoginError(failure.message)
      } else {
        setError(failure instanceof PortalError ? failure.message : 'La décision n’a pas pu être enregistrée.')
      }
      setBusy(false)
      return false
    }
    try {
      const next = await getAdminSnapshot()
      setSnapshot(next)
      setMessage(command.kind === 'kyc-validate' ? 'Identité vérifiée.' : 'Dossier refusé.')
    } catch {
      setError('La décision a été enregistrée, mais les données n’ont pas pu être actualisées. Rechargez la page.')
    }
    setBusy(false)
    return true
  }

  const uploadMemberPhoto = async (userId: string, file: File): Promise<boolean> => {
    if (busy || !snapshot) return false
    setBusy(true)
    setMessage('')
    setError('')
    try {
      await uploadAdminProfilePhoto(userId, file)
    } catch (failure) {
      if (failure instanceof PortalError && failure.status === 401) {
        setSnapshot(null)
        setPhase('login')
        setLoginError(failure.message)
      } else {
        setError(failure instanceof PortalError ? failure.message : 'La photo de profil n’a pas pu être enregistrée.')
      }
      setBusy(false)
      return false
    }
    try {
      const next = await getAdminSnapshot()
      setSnapshot(next)
      setNetworkReload((value) => value + 1)
      setMessage('La photo de profil a été enregistrée.')
    } catch {
      setError('La photo a été enregistrée, mais les données n’ont pas pu être actualisées. Rechargez la page.')
    }
    setBusy(false)
    return true
  }

  const run = async (command: AdminCommand): Promise<boolean> => {
    if (busy || !snapshot) return false
    setBusy(true)
    setMessage('')
    setError('')
    try {
      await runAdminCommand(command)
    } catch (failure) {
      if (failure instanceof PortalError && failure.status === 401) {
        setSnapshot(null)
        setPhase('login')
        setLoginError(failure.message)
      } else {
        setError(failure instanceof PortalError ? failure.message : 'La modification n’a pas pu être enregistrée.')
      }
      setBusy(false)
      return false
    }
    try {
      const next = await getAdminSnapshot()
      setSnapshot(next)
      setNetworkReload((value) => value + 1)
      setMessage('La modification a été enregistrée.')
    } catch {
      setError('La modification a été enregistrée, mais les données n’ont pas pu être actualisées. Rechargez la page.')
    }
    setBusy(false)
    return true
  }

  if (phase === 'loading') {
    return (
      <AdminGate>
        <div className="admin-gate-card admin-gate-card--center" role="status">
          <span className="ad-spinner" aria-hidden="true" />
          <p>Vérification de l’accès administrateur…</p>
        </div>
      </AdminGate>
    )
  }

  if (phase === 'login') {
    return <AdminLogin onSubmit={(email, password) => { void submitLogin(email, password) }} busy={loginBusy} error={loginError} />
  }

  if (phase === 'denied') {
    return (
      <AdminGate>
        <div className="admin-gate-card admin-gate-card--center">
          <span className="ad-locked__icon"><Lock size={28} aria-hidden="true" /></span>
          <h1>Accès refusé</h1>
          <p className="admin-gate-text">
            Ce compte ne dispose pas d’un rôle d’administration actif pour HUMANET CONTROL. Cette tentative est enregistrée dans le journal d’audit.
          </p>
          <div className="ad-actions ad-actions--center">
            <button className="ad-btn ad-btn--primary" type="button" onClick={() => { void logout() }} disabled={logoutBusy}>
              <LogOut size={15} aria-hidden="true" /> {logoutBusy ? 'Déconnexion…' : 'Se déconnecter'}
            </button>
            <a className="ad-btn ad-btn--ghost" href="/espace-membre">Ouvrir mon espace membre</a>
          </div>
        </div>
      </AdminGate>
    )
  }

  if (phase === 'error' || !snapshot) {
    return (
      <AdminGate>
        <div className="admin-gate-card admin-gate-card--center" role="alert">
          <span className="ad-locked__icon"><Lock size={28} aria-hidden="true" /></span>
          <h1>Service administrateur indisponible</h1>
          <p className="admin-gate-text">{error || 'Le service est momentanément indisponible.'}</p>
          <div className="ad-actions ad-actions--center">
            <button className="ad-btn ad-btn--primary" type="button" onClick={() => { setPhase('loading'); void enter() }}>Réessayer</button>
          </div>
        </div>
      </AdminGate>
    )
  }

  const canView = snapshot.admin.permissions.includes(adminViewPermissions[view])

  const renderView = () => {
    if (!canView) {
      return <AdminEmpty icon={Lock} title="Accès refusé">Votre rôle ne donne pas accès à ce module. Utilisez le menu pour ouvrir une page autorisée.</AdminEmpty>
    }
    switch (view) {
      case 'tableau-de-bord':
        return <AdminDashboardView snapshot={snapshot} onOpenReport={(days) => { setReportDays(days); window.location.hash = 'rapports'; setView('rapports') }} />
      case 'analytics':
        return <AdminAnalyticsView snapshot={snapshot} />
      case 'activite':
        return <AdminActivityView snapshot={snapshot} />
      case 'membres':
        return <AdminMembersView snapshot={snapshot} run={run} runKyc={runKyc} uploadPhoto={uploadMemberPhoto} busy={busy} />
      case 'candidatures':
        return <AdminApplicationsView snapshot={snapshot} run={run} busy={busy} />
      case 'pdhf':
        return <AdminPdhfView snapshot={snapshot} run={run} busy={busy} />
      case 'reseau':
        return (
          <AdminNetworkManagerView
            network={networkSnapshot}
            loading={networkLoading}
            error={networkError}
            commandError={error}
            run={run}
            busy={busy}
            onRetry={() => setNetworkReload((value) => value + 1)}
          />
        )
      case 'ecosysteme':
        return <AdminEcosystemView snapshot={snapshot} run={run} busy={busy} />
      case 'formations':
        return (
          <AdminFormationsWorkspace
            snapshot={snapshot}
            run={run}
            busy={busy}
            lms={lmsSnapshot}
            lmsLoading={lmsLoading}
            lmsError={lmsError}
            runLms={runLms}
            lmsCommandError={error}
            onLmsRetry={() => setLmsReload((value) => value + 1)}
          />
        )
      case 'projets':
        return <AdminProjectsView snapshot={snapshot} />
      case 'finances':
        return <AdminFinanceView snapshot={snapshot} section="finances" />
      case 'mindcoin':
        return <AdminMindcoinView />
      case 'transactions':
        return <AdminFinanceView snapshot={snapshot} section="transactions" />
      case 'commissions':
        return <AdminFinanceView snapshot={snapshot} section="commissions" />
      case 'humanet-ai':
        return <AdminAiView snapshot={snapshot} />
      case 'rapports':
        return <AdminReportsView snapshot={snapshot} days={reportDays} onDaysChange={setReportDays} />
      case 'securite':
        return <AdminSecurityView snapshot={snapshot} run={run} busy={busy} />
      case 'administrateurs':
        return <AdminAdminsView snapshot={snapshot} run={run} busy={busy} />
      case 'parametres':
        return <AdminSettingsView snapshot={snapshot} />
      case 'journaux':
        return <AdminAuditView snapshot={snapshot} />
      default:
        return null
    }
  }

  return (
    <AdminShell
      admin={snapshot.admin}
      view={view}
      alerts={snapshot.dashboard?.alerts ?? []}
      onLogout={() => { void logout() }}
      logoutBusy={logoutBusy}
    >
      {message && <div className="ad-success-banner" role="status">{message}</div>}
      {error && <div className="ad-error-banner" role="alert">{error}</div>}
      {renderView()}
    </AdminShell>
  )
}
