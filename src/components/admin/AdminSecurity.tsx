import { useMemo, useState } from 'react'
import {
  CheckCircle2,
  Download,
  KeyRound,
  Lock,
  Search,
  ShieldCheck,
  UserCog,
  Users,
} from 'lucide-react'

import {
  AdminCard,
  AdminEmpty,
  AdminModal,
  ConfirmDialog,
  Pagination,
  StatusPill,
  auditActionLabel,
  downloadCsv,
  formatDateTimeSafe,
  formatDetails,
} from '@/components/admin/admin-ui'
import type { RunAdminCommand } from '@/components/admin/types'
import {
  adminRoleDescriptions,
  adminRoles,
  permissionLabels,
  roleLabels,
  type AdminRole,
  type AdminSnapshot,
} from '@/lib/admin-schema'
import { initials } from '@/lib/member-format'

export function AdminSecurityView({
  snapshot, run, busy,
}: {
  snapshot: AdminSnapshot
  run: RunAdminCommand
  busy: boolean
}) {
  const canView = snapshot.admin.permissions.includes('security.view')
  const canManage = snapshot.admin.permissions.includes('security.manage')
  const [pendingRevoke, setPendingRevoke] = useState<{ id: string; name: string } | null>(null)
  const now = Date.now()
  const sessions = snapshot.sessions
  const activeSessions = sessions.filter((session) => !session.revokedAt && new Date(session.expiresAt).getTime() > now)
  const deniedEvents = snapshot.audit.filter((entry) => entry.outcome === 'denied').slice(0, 8)

  if (!canView) {
    return <AdminEmpty icon={Lock} title="Sécurité non accessible">Votre rôle ne donne pas accès au module Sécurité.</AdminEmpty>
  }

  const confirmRevoke = async () => {
    if (!pendingRevoke) return
    const ok = await run({ kind: 'session-revoke', sessionId: pendingRevoke.id })
    if (ok) setPendingRevoke(null)
  }

  return (
    <div className="ad-page">
      <header className="ad-page-head">
        <div>
          <span className="ad-eyebrow">Security &amp; System</span>
          <h1>Sécurité</h1>
          <p>Sessions administratives réelles, état des protections et tentatives refusées journalisées.</p>
        </div>
        <StatusPill tone="green">Session active</StatusPill>
      </header>

      <div className="ad-mini-stats">
        <div><span>Sessions actives</span><strong>{activeSessions.length}</strong><small>{sessions.length} session(s) enregistrée(s)</small></div>
        <div><span>Session courante</span><strong>{snapshot.admin.sessionExpiresAt ? formatDateTimeSafe(snapshot.admin.sessionExpiresAt) : '—'}</strong><small>Expiration automatique après 8 h</small></div>
        <div><span>Double authentification (MFA)</span><strong>Non configurée</strong><small>Aucun service MFA activé</small></div>
        <div><span>Tentatives refusées (7 j)</span><strong>{deniedEvents.length > 0 ? deniedEvents.length : '0'}</strong><small>{snapshot.audit.length > 0 ? 'Issues du journal d’audit' : 'Journal d’audit non accessible'}</small></div>
      </div>

      <AdminCard title="Protections actives" subtitle="État réel de la configuration serveur">
        <ul className="ad-status-list ad-status-list--two">
          <li><span><ShieldCheck size={15} aria-hidden="true" /> Connexion chiffrée</span><StatusPill tone={window.location.protocol === 'https:' ? 'green' : 'amber'}>{window.location.protocol === 'https:' ? 'HTTPS actif' : 'HTTP local'}</StatusPill></li>
          <li><span><KeyRound size={15} aria-hidden="true" /> Cookie de session administrateur</span><StatusPill tone="green">HttpOnly · SameSite Strict</StatusPill></li>
          <li><span><CheckCircle2 size={15} aria-hidden="true" /> Vérification des permissions</span><StatusPill tone="green">Côté serveur et base</StatusPill></li>
          <li><span><Lock size={15} aria-hidden="true" /> Limitation des tentatives</span><StatusPill tone="green">10 échecs / 10 min</StatusPill></li>
          <li><span><CheckCircle2 size={15} aria-hidden="true" /> Journal d’audit</span><StatusPill tone="green">Append-only (immuable)</StatusPill></li>
          <li><span><Lock size={15} aria-hidden="true" /> MFA administrateurs</span><StatusPill tone="amber">Non configuré</StatusPill></li>
        </ul>
      </AdminCard>

      <AdminCard title="Sessions administratives" subtitle="Révocation immédiate côté serveur ; les sessions révoquées ou expirées ne donnent plus accès.">
        {sessions.length > 0 ? (
          <div className="ad-table-wrap">
            <table className="ad-table">
              <thead>
                <tr>
                  <th>Administrateur</th>
                  <th>Créée le</th>
                  <th>Dernière activité</th>
                  <th>Expiration</th>
                  <th>Statut</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {sessions.map((session) => {
                  const revoked = Boolean(session.revokedAt)
                  const expired = new Date(session.expiresAt).getTime() <= now
                  return (
                    <tr key={session.id}>
                      <td><strong>{session.name}</strong><small>{session.email}</small></td>
                      <td>{formatDateTimeSafe(session.createdAt)}</td>
                      <td>{formatDateTimeSafe(session.lastSeenAt)}</td>
                      <td>{formatDateTimeSafe(session.expiresAt)}</td>
                      <td>
                        {session.current
                          ? <StatusPill tone="cyan">Courante</StatusPill>
                          : revoked
                            ? <StatusPill tone="red">Révoquée</StatusPill>
                            : expired
                              ? <StatusPill tone="slate">Expirée</StatusPill>
                              : <StatusPill tone="green">Active</StatusPill>}
                      </td>
                      <td>
                        {canManage && !revoked && !session.current ? (
                          <button className="ad-btn ad-btn--danger ad-btn--small" type="button" onClick={() => setPendingRevoke({ id: session.id, name: session.name })} disabled={busy}>
                            Révoquer
                          </button>
                        ) : !revoked && session.current ? (
                          <span className="ad-muted" title="Utilisez le bouton Déconnexion pour fermer votre propre session.">Session en cours</span>
                        ) : null}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <AdminEmpty icon={ShieldCheck} title="Aucune session enregistrée">Les sessions administrateur apparaîtront ici.</AdminEmpty>
        )}
        {!canManage && <p className="ad-inline-note"><Lock size={13} aria-hidden="true" /> La révocation nécessite la permission « Révoquer les sessions administratives ».</p>}
      </AdminCard>

      <AdminCard title="Tentatives refusées récentes" subtitle="Accès non autorisés enregistrés dans le journal d’audit">
        {snapshot.audit.length === 0 ? (
          <p className="ad-muted"><Lock size={13} aria-hidden="true" /> Le journal d’audit n’est pas accessible avec votre rôle.</p>
        ) : deniedEvents.length === 0 ? (
          <AdminEmpty icon={CheckCircle2} title="Aucune tentative refusée">Aucun accès refusé n’est enregistré dans les 200 derniers événements d’audit.</AdminEmpty>
        ) : (
          <ul className="ad-list">
            {deniedEvents.map((entry) => (
              <li key={String(entry.id)} className="ad-list__item">
                <div className="ad-list__head">
                  <strong>{auditActionLabel(entry.action)}</strong>
                  <StatusPill tone="red">Refusé</StatusPill>
                </div>
                <p>{entry.actorName}{entry.actorEmail ? ` · ${entry.actorEmail}` : ''} · {formatDateTimeSafe(entry.occurredAt)}</p>
                <small>{formatDetails(entry.details)}</small>
              </li>
            ))}
          </ul>
        )}
      </AdminCard>

      <ConfirmDialog
        open={pendingRevoke !== null}
        title="Révoquer cette session ?"
        description={pendingRevoke ? `La session de ${pendingRevoke.name} sera fermée immédiatement. Ce compte devra rouvrir une session administrateur.` : ''}
        confirmLabel="Révoquer la session"
        tone="danger"
        busy={busy}
        onConfirm={() => { void confirmRevoke() }}
        onCancel={() => setPendingRevoke(null)}
      />
    </div>
  )
}

function AdminEditModal({
  account, snapshot, run, busy, onClose,
}: {
  account: AdminSnapshot['admins'][number]
  snapshot: AdminSnapshot
  run: RunAdminCommand
  busy: boolean
  onClose: () => void
}) {
  const isSelf = account.userId === snapshot.admin.userId
  const [role, setRole] = useState<AdminRole>(account.role)
  const [active, setActive] = useState(account.active)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const changed = role !== account.role || active !== account.active

  const submit = async () => {
    const ok = await run({ kind: 'admin-update', userId: account.userId, role, active })
    if (ok) onClose()
  }

  return (
    <AdminModal
      title={`${account.firstName} ${account.lastName}`}
      subtitle={account.email}
      onClose={busy ? () => {} : onClose}
    >
      <dl className="ad-defs ad-defs--grid">
        <div><dt>Rôle actuel</dt><dd>{roleLabels[account.role]}</dd></div>
        <div><dt>Ajouté le</dt><dd>{formatDateTimeSafe(account.createdAt)}</dd></div>
        <div><dt>Dernière session</dt><dd>{account.lastLoginAt ? formatDateTimeSafe(account.lastLoginAt) : 'Jamais'}</dd></div>
        <div><dt>Statut</dt><dd>{account.active ? 'Actif' : 'Désactivé'}</dd></div>
      </dl>

      {isSelf && (
        <p className="ad-inline-note"><Lock size={13} aria-hidden="true" /> Vous ne pouvez pas modifier votre propre rôle ni désactiver votre propre compte.</p>
      )}

      <div className="ad-form">
        <label className="ad-field">
          <span>Rôle</span>
          <select className="ad-select" value={role} onChange={(event) => setRole(event.target.value as AdminRole)} disabled={isSelf}>
            {adminRoles.map((item) => <option key={item} value={item}>{roleLabels[item]}</option>)}
          </select>
        </label>
        <p className="ad-muted">{adminRoleDescriptions[role]}</p>
        <label className="ad-check">
          <input type="checkbox" checked={active} onChange={(event) => setActive(event.target.checked)} disabled={isSelf} />
          <span>Compte administrateur actif (décocher retire immédiatement tous les accès et révoque ses sessions)</span>
        </label>
        <div className="ad-actions">
          <button className="ad-btn ad-btn--primary" type="button" onClick={() => setConfirmOpen(true)} disabled={busy || !changed || (isSelf && changed)}>
            Enregistrer les modifications
          </button>
          <button className="ad-btn ad-btn--ghost" type="button" onClick={onClose} disabled={busy}>Annuler</button>
        </div>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        title="Confirmer la modification ?"
        description={`Le compte de ${account.firstName} ${account.lastName} passera au rôle « ${roleLabels[role]} » et sera ${active ? 'actif' : 'désactivé'}.${!active ? ' Ses sessions seront révoquées immédiatement.' : ''} L’opération est journalisée.`}
        confirmLabel="Confirmer"
        tone={active ? 'primary' : 'danger'}
        busy={busy}
        onConfirm={() => { void submit() }}
        onCancel={() => setConfirmOpen(false)}
      />
    </AdminModal>
  )
}

export function AdminAdminsView({
  snapshot, run, busy,
}: {
  snapshot: AdminSnapshot
  run: RunAdminCommand
  busy: boolean
}) {
  const canView = snapshot.admin.permissions.includes('admins.view')
  const canManage = snapshot.admin.permissions.includes('admins.manage')
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<AdminRole>('support')
  const [localError, setLocalError] = useState('')
  const [confirmGrant, setConfirmGrant] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const selected = snapshot.admins.find((account) => account.userId === selectedId) ?? null

  if (!canView) {
    return <AdminEmpty icon={Lock} title="Administrateurs non accessibles">Votre rôle ne donne pas accès à la gestion des administrateurs.</AdminEmpty>
  }

  const openGrant = () => {
    setLocalError('')
    const value = email.trim()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
      setLocalError('Indiquez une adresse électronique valide.')
      return
    }
    setConfirmGrant(true)
  }

  const grant = async () => {
    const ok = await run({ kind: 'admin-grant', email: email.trim(), role })
    if (ok) {
      setEmail('')
      setRole('support')
      setLocalError('')
      setConfirmGrant(false)
    }
  }

  return (
    <div className="ad-page">
      <header className="ad-page-head">
        <div>
          <span className="ad-eyebrow">Security &amp; System</span>
          <h1>Administrateurs</h1>
          <p>Comptes disposant d’un accès privé et rôle attribué, avec contrôle des permissions côté serveur.</p>
        </div>
        <span className="ad-stat-chip"><UserCog size={15} aria-hidden="true" /> {snapshot.admins.length} administrateur{snapshot.admins.length > 1 ? 's' : ''}</span>
      </header>

      {canManage && (
        <AdminCard title="Ajouter un administrateur" subtitle="Le compte doit être un membre actif avec une adresse électronique confirmée.">
          <div className="ad-form ad-form--inline">
            <label className="ad-field">
              <span>Adresse électronique du membre</span>
              <input className="ad-input" type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="membre@exemple.org" autoComplete="off" />
            </label>
            <label className="ad-field">
              <span>Rôle</span>
              <select className="ad-select" value={role} onChange={(event) => setRole(event.target.value as AdminRole)}>
                {adminRoles.map((item) => <option key={item} value={item}>{roleLabels[item]}</option>)}
              </select>
            </label>
            <button className="ad-btn ad-btn--primary" type="button" onClick={openGrant} disabled={busy || email.trim().length === 0}>
              Accorder l’accès
            </button>
          </div>
          {localError && <p className="ad-error" role="alert">{localError}</p>}
          <p className="ad-muted">{adminRoleDescriptions[role]}</p>
        </AdminCard>
      )}

      <AdminCard title="Comptes administrateurs" subtitle="La modification et la désactivation sont journalisées">
        {snapshot.admins.length > 0 ? (
          <div className="ad-table-wrap">
            <table className="ad-table">
              <thead>
                <tr>
                  <th>Administrateur</th>
                  <th>Rôle</th>
                  <th>Statut</th>
                  <th>Dernière session</th>
                  <th>Ajouté le</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {snapshot.admins.map((account) => (
                  <tr key={account.userId}>
                    <td>
                      <div className="ad-person">
                        <span className="admin-avatar" aria-hidden="true">{initials(account.firstName, account.lastName)}</span>
                        <div><strong>{account.firstName} {account.lastName}{account.userId === snapshot.admin.userId ? ' (vous)' : ''}</strong><small>{account.email}</small></div>
                      </div>
                    </td>
                    <td>{roleLabels[account.role]}</td>
                    <td>{account.active ? <StatusPill tone="green">Actif</StatusPill> : <StatusPill tone="red">Désactivé</StatusPill>}</td>
                    <td>{account.lastLoginAt ? formatDateTimeSafe(account.lastLoginAt) : 'Jamais'}</td>
                    <td>{formatDateTimeSafe(account.createdAt)}</td>
                    <td>{canManage ? <button className="ad-btn ad-btn--ghost ad-btn--small" type="button" onClick={() => setSelectedId(account.userId)}>Gérer</button> : <span className="ad-muted">Lecture seule</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <AdminEmpty icon={Users} title="Aucun administrateur enregistré">Ajoutez un compte pour ouvrir l’accès privé.</AdminEmpty>
        )}
        {!canManage && <p className="ad-inline-note"><Lock size={13} aria-hidden="true" /> La gestion des administrateurs nécessite la permission correspondante.</p>}
      </AdminCard>

      <div className="ad-grid ad-grid--two">
        <AdminCard title="Rôles et permissions" subtitle="Attribuées côté serveur à chaque requête">
          <div className="ad-role-list">
            {adminRoles.map((item) => (
              <details key={item} className="ad-details">
                <summary>{roleLabels[item]}</summary>
                <p className="ad-muted">{adminRoleDescriptions[item]}</p>
              </details>
            ))}
          </div>
        </AdminCard>
        <AdminCard title="Vos permissions effectives" subtitle={`Rôle : ${roleLabels[snapshot.admin.role]}`}>
          <div className="ad-chip-row">
            {snapshot.admin.permissions.map((permission) => (
              <StatusPill tone="cyan" key={permission}>{permissionLabels[permission]}</StatusPill>
            ))}
          </div>
        </AdminCard>
      </div>

      <ConfirmDialog
        open={confirmGrant}
        title="Accorder l’accès administrateur ?"
        description={`Le compte ${email.trim()} recevra le rôle « ${roleLabels[role]} ». Il pourra ouvrir une session administrateur et toutes ses actions seront journalisées.`}
        confirmLabel="Accorder l’accès"
        busy={busy}
        onConfirm={() => { void grant() }}
        onCancel={() => setConfirmGrant(false)}
      />

      {selected && (
        <AdminEditModal
          key={selected.userId}
          account={selected}
          snapshot={snapshot}
          run={run}
          busy={busy}
          onClose={() => setSelectedId(null)}
        />
      )}
    </div>
  )
}

export function AdminSettingsView({ snapshot }: { snapshot: AdminSnapshot }) {
  const canView = snapshot.admin.permissions.includes('settings.view')
  const settings = snapshot.settings
  if (!canView || !settings) {
    return <AdminEmpty icon={Lock} title="Paramètres non accessibles">Votre rôle ne donne pas accès aux paramètres.</AdminEmpty>
  }
  return (
    <div className="ad-page">
      <header className="ad-page-head">
        <div>
          <span className="ad-eyebrow">Security &amp; System</span>
          <h1>Paramètres</h1>
          <p>État réel du portail, de l’identité institutionnelle, des documents légaux, des modules et des services.</p>
        </div>
      </header>

      <div className="ad-grid ad-grid--two">
        <AdminCard title="Portail membre" subtitle="État enregistré dans la base">
          <dl className="ad-defs ad-defs--grid">
            <div><dt>Ouverture du portail</dt><dd><StatusPill tone={settings.portalOpen ? 'green' : 'amber'}>{settings.portalOpen ? 'Ouvert' : 'Fermé'}</StatusPill></dd></div>
            <div><dt>Clé de signature serveur</dt><dd><StatusPill tone={settings.signingKeyConfigured ? 'green' : 'red'}>{settings.signingKeyConfigured ? 'Configurée' : 'Manquante'}</StatusPill></dd></div>
            <div><dt>Version des conditions</dt><dd>{settings.termsVersion ?? 'Non définie'}</dd></div>
            <div><dt>Version de la politique</dt><dd>{settings.privacyVersion ?? 'Non définie'}</dd></div>
          </dl>
          <div className="ad-subblock">
            <h3>Documents légaux publiés</h3>
            <ul className="ad-bullets">
              <li>Conditions d’utilisation : {settings.termsUrl ? <a className="ad-link" href={settings.termsUrl} target="_blank" rel="noreferrer">{settings.termsUrl}</a> : 'non configurées'}</li>
              <li>Politique de confidentialité : {settings.privacyUrl ? <a className="ad-link" href={settings.privacyUrl} target="_blank" rel="noreferrer">{settings.privacyUrl}</a> : 'non configurée'}</li>
            </ul>
          </div>
        </AdminCard>

        <AdminCard title="Identité institutionnelle" subtitle="Référence du site HUMANET FOUNDATION">
          <dl className="ad-defs ad-defs--grid">
            <div><dt>Organisation</dt><dd>HUMANET FOUNDATION</dd></div>
            <div><dt>Devise</dt><dd>Innover • Connecter • Bâtir.</dd></div>
            <div><dt>Période de référence</dt><dd>Fondation, écosystème et PDHF</dd></div>
            <div><dt>Version du centre</dt><dd>1.0.0</dd></div>
          </dl>
          <p className="ad-inline-note"><Lock size={13} aria-hidden="true" /> La modification de l’identité et des documents légaux n’est pas activée depuis ce centre : elle nécessite une opération serveur contrôlée.</p>
        </AdminCard>
      </div>

      <div className="ad-grid ad-grid--two">
        <AdminCard title="Notifications et rapports" subtitle="Services réellement configurés">
          <ul className="ad-status-list">
            <li><span>Notifications administratives</span><StatusPill tone={settings.notificationsConfigured ? 'green' : 'amber'}>{settings.notificationsConfigured ? 'Configuré' : 'Non configuré'}</StatusPill></li>
            <li><span>Rapports automatiques</span><StatusPill tone={settings.reportAutomationConfigured ? 'green' : 'amber'}>{settings.reportAutomationConfigured ? 'Configuré' : 'Non configuré'}</StatusPill></li>
            <li><span>Double authentification (MFA)</span><StatusPill tone={settings.mfaConfigured ? 'green' : 'amber'}>{settings.mfaConfigured ? 'Configuré' : 'Non configuré'}</StatusPill></li>
          </ul>
          <p className="ad-muted">Aucun bouton d’enregistrement n’est affiché pour ces services, car ils ne sont pas configurés côté serveur.</p>
        </AdminCard>

        <AdminCard title="Modules de la plateforme" subtitle="Disponibilité réelle constatée">
          <ul className="ad-status-list">
            {snapshot.ecosystem.map((entry) => (
              <li key={entry.slug}><span>{entry.name}</span><StatusPill tone={entry.configured ? 'green' : 'amber'}>{entry.configured ? `Configuré · ${entry.activity} activité(s)` : 'Non configuré'}</StatusPill></li>
            ))}
            <li><span>Module financier</span><StatusPill tone={snapshot.finance?.configured ? 'green' : 'amber'}>{snapshot.finance === null ? 'Non accessible' : snapshot.finance.configured ? 'Configuré' : 'Non configuré'}</StatusPill></li>
            <li><span>HUMANET AI</span><StatusPill tone={snapshot.ai?.configured ? 'green' : 'amber'}>{snapshot.ai === null ? 'Non accessible' : snapshot.ai.configured ? 'Configuré' : 'Non configuré'}</StatusPill></li>
          </ul>
          {snapshot.admin.permissions.includes('admins.view') && (
            <p className="ad-inline-note"><UserCog size={13} aria-hidden="true" /> {snapshot.admins.length} administrateur(s) — <a className="ad-link" href="#administrateurs">gérer les administrateurs</a></p>
          )}
        </AdminCard>
      </div>
    </div>
  )
}

export function AdminAuditView({ snapshot }: { snapshot: AdminSnapshot }) {
  const canView = snapshot.admin.permissions.includes('audit.view')
  const canExport = snapshot.admin.permissions.includes('reports.export')
  const [outcome, setOutcome] = useState('all')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const pageSize = 12

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    return snapshot.audit.filter((entry) => {
      if (outcome !== 'all' && entry.outcome !== outcome) return false
      if (!term) return true
      return [
        auditActionLabel(entry.action), entry.action, entry.actorName, entry.actorEmail ?? '',
        entry.resourceType, entry.resourceId ?? '', formatDetails(entry.details),
      ].some((value) => value.toLowerCase().includes(term))
    })
  }, [snapshot.audit, outcome, search])

  if (!canView) {
    return <AdminEmpty icon={Lock} title="Journal d’audit non accessible">Votre rôle ne donne pas accès au journal d’audit.</AdminEmpty>
  }

  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize))
  const currentPage = Math.min(page, pageCount)
  const rows = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize)

  const exportAudit = () => {
    if (!canExport) return
    downloadCsv('humanet-journal-audit.csv', [
      ['Date', 'Acteur', 'E-mail', 'Action', 'Ressource', 'Résultat', 'Détails'],
      ...filtered.map((entry) => [
        entry.occurredAt, entry.actorName, entry.actorEmail ?? '', auditActionLabel(entry.action),
        `${entry.resourceType}${entry.resourceId ? ` : ${entry.resourceId}` : ''}`, entry.outcome, formatDetails(entry.details),
      ]),
    ])
  }

  return (
    <div className="ad-page">
      <header className="ad-page-head">
        <div>
          <span className="ad-eyebrow">Security &amp; System</span>
          <h1>Journaux d’audit</h1>
          <p>Journal en lecture seule : acteur, action, ressource, date, résultat et métadonnées utiles. Protégé contre toute modification.</p>
        </div>
        <span className="ad-stat-chip"><ShieldCheck size={15} aria-hidden="true" /> {snapshot.audit.length} événement{snapshot.audit.length > 1 ? 's' : ''}</span>
      </header>

      <AdminCard
        title={`${filtered.length} entrée${filtered.length > 1 ? 's' : ''}`}
        subtitle="Les 200 derniers événements d’audit réels"
        action={(
          <div className="ad-actions ad-actions--wrap">
            <div className="ad-input-icon">
              <Search size={15} aria-hidden="true" />
              <input className="ad-input" type="search" placeholder="Acteur, action, ressource…" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1) }} aria-label="Rechercher dans le journal d’audit" />
            </div>
            <select className="ad-select" value={outcome} onChange={(event) => { setOutcome(event.target.value); setPage(1) }} aria-label="Filtrer par résultat">
              <option value="all">Tous les résultats</option>
              <option value="success">Succès</option>
              <option value="denied">Refusé</option>
              <option value="failure">Échec</option>
            </select>
            {canExport && (
              <button className="ad-btn ad-btn--ghost ad-btn--small" type="button" onClick={exportAudit} disabled={filtered.length === 0}>
                <Download size={14} aria-hidden="true" /> CSV
              </button>
            )}
          </div>
        )}
      >
        {rows.length > 0 ? (
          <>
            <div className="ad-table-wrap">
              <table className="ad-table ad-table--audit">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Acteur</th>
                    <th>Action</th>
                    <th>Ressource</th>
                    <th>Résultat</th>
                    <th>Détails</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((entry) => (
                    <tr key={String(entry.id)}>
                      <td>{formatDateTimeSafe(entry.occurredAt)}</td>
                      <td><strong>{entry.actorName}</strong><small>{entry.actorEmail ?? '—'}</small></td>
                      <td>{auditActionLabel(entry.action)}</td>
                      <td>{entry.resourceType || '—'}<small>{entry.resourceId ?? ''}</small></td>
                      <td>
                        <StatusPill tone={entry.outcome === 'success' ? 'green' : entry.outcome === 'denied' ? 'red' : 'amber'}>
                          {entry.outcome === 'success' ? 'Succès' : entry.outcome === 'denied' ? 'Refusé' : 'Échec'}
                        </StatusPill>
                      </td>
                      <td className="ad-table__details">{formatDetails(entry.details)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination page={currentPage} pageCount={pageCount} onChange={setPage} />
          </>
        ) : (
          <AdminEmpty icon={ShieldCheck} title={snapshot.audit.length === 0 ? 'Aucun événement d’audit' : 'Aucune entrée ne correspond aux filtres'}>
            {snapshot.audit.length === 0 ? 'Les actions d’administration seront enregistrées ici.' : 'Modifiez les filtres pour élargir les résultats.'}
          </AdminEmpty>
        )}
      </AdminCard>
    </div>
  )
}
