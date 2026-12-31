import { useMemo } from 'react'
import {
  ArrowLeftRight,
  BarChart3,
  Bot,
  Coins,
  Download,
  FileText,
  Info,
  Lock,
  Printer,
  ShieldCheck,
  Wallet,
} from 'lucide-react'

import {
  AdminCard,
  AdminEmpty,
  StatusPill,
  auditActionLabel,
  daysAgoIso,
  downloadCsv,
  formatDateTimeSafe,
  formatDetails,
} from '@/components/admin/admin-ui'
import type { AdminPermission, AdminSnapshot } from '@/lib/admin-schema'
import { applicationStatusLabels, formatDateTime } from '@/lib/member-format'

type FinanceSection = 'finances' | 'transactions' | 'commissions'

const financeCopy: Record<FinanceSection, { title: string; subtitle: string }> = {
  finances: {
    title: 'Finances',
    subtitle: 'Vue financière globale, recettes, dépenses et rapprochement.',
  },
  transactions: {
    title: 'Transactions',
    subtitle: 'Transactions réelles et suivi de leur vérification.',
  },
  commissions: {
    title: 'Commissions',
    subtitle: 'Commissions calculées par les services métier existants.',
  },
}

export function AdminFinanceView({
  snapshot, section,
}: {
  snapshot: AdminSnapshot
  section: FinanceSection
}) {
  const copy = financeCopy[section]
  const finance = snapshot.finance

  if (finance === null) {
    return (
      <div className="ad-page">
        <header className="ad-page-head">
          <div><span className="ad-eyebrow">Financial Control</span><h1>{copy.title}</h1><p>{copy.subtitle}</p></div>
        </header>
        <AdminEmpty icon={Lock} title="Module financier non accessible">
          Ce module est protégé par une permission financière spécifique. Votre rôle ne la possède pas.
        </AdminEmpty>
      </div>
    )
  }

  return (
    <div className="ad-page">
      <header className="ad-page-head">
        <div><span className="ad-eyebrow">Financial Control</span><h1>{copy.title}</h1><p>{copy.subtitle}</p></div>
        <StatusPill tone={finance.configured ? 'green' : 'amber'}>{finance.configured ? 'Configuré' : 'Non configuré'}</StatusPill>
      </header>

      {!finance.configured ? (
        <AdminCard className="ad-locked-card">
          <div className="ad-locked">
            <span className="ad-locked__icon"><Lock size={26} aria-hidden="true" /></span>
            <div>
              <h2>Module financier non activé</h2>
              <p>{finance.reason}</p>
              <p className="ad-inline-note">
                <Info size={14} aria-hidden="true" /> Aucune transaction, aucun solde, aucune commission et aucune validation de paiement ne sont simulés. Les tables financières n’existent pas dans la base.
              </p>
            </div>
          </div>
          <div className="ad-locked__grid">
            <div><ArrowLeftRight size={17} aria-hidden="true" /><span>Transactions</span><StatusPill tone="slate">Non disponible</StatusPill></div>
            <div><Wallet size={17} aria-hidden="true" /><span>Recettes et dépenses</span><StatusPill tone="slate">Non disponible</StatusPill></div>
            <div><Coins size={17} aria-hidden="true" /><span>Commissions</span><StatusPill tone="slate">Non disponible</StatusPill></div>
            <div><ShieldCheck size={17} aria-hidden="true" /><span>Rapprochement</span><StatusPill tone="slate">Non disponible</StatusPill></div>
          </div>
          <p className="ad-muted">
            Aucun bouton d’opération n’est affiché tant que les services métier et les contrôles serveur ne sont pas configurés.
          </p>
        </AdminCard>
      ) : (
        <>
          <AdminCard title={copy.title} subtitle="Données financières réelles issues des services configurés">
            {section === 'commissions' ? (
              finance.commissions.length > 0 ? (
                <div className="ad-table-wrap">
                  <table className="ad-table">
                    <thead><tr><th>Commission</th><th>Détails réels</th></tr></thead>
                    <tbody>
                      {finance.commissions.map((item, index) => (
                        <tr key={index}><td>#{index + 1}</td><td>{JSON.stringify(item)}</td></tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <AdminEmpty icon={Coins} title="Aucune commission enregistrée">Le module est configuré, mais aucun service de commission n’a enregistré de donnée.</AdminEmpty>
              )
            ) : section === 'transactions' ? (
              finance.transactions.length > 0 ? (
                <div className="ad-table-wrap">
                  <table className="ad-table">
                    <thead><tr><th>Transaction</th><th>Détails réels</th></tr></thead>
                    <tbody>
                      {finance.transactions.map((item, index) => (
                        <tr key={index}><td>#{index + 1}</td><td>{JSON.stringify(item)}</td></tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <AdminEmpty icon={ArrowLeftRight} title="Aucune transaction enregistrée">Le module est configuré, mais aucun service de transaction n’a enregistré de donnée.</AdminEmpty>
              )
            ) : (
              <AdminEmpty icon={Wallet} title="Aucune donnée financière">Le module est configuré, mais aucune écriture financière n’est enregistrée.</AdminEmpty>
            )}
          </AdminCard>
        </>
      )}
    </div>
  )
}

export function AdminAiView({ snapshot }: { snapshot: AdminSnapshot }) {
  const ai = snapshot.ai
  if (ai === null) {
    return (
      <AdminEmpty icon={Lock} title="HUMANET AI non accessible">
        Ce module nécessite la permission « Accéder à HUMANET AI ».
      </AdminEmpty>
    )
  }
  return (
    <div className="ad-page">
      <header className="ad-page-head">
        <div>
          <span className="ad-eyebrow">Intelligence</span>
          <h1>HUMANET AI</h1>
          <p>Assistant d’analyse et de rapport, héritant des permissions de l’administrateur connecté.</p>
        </div>
        <StatusPill tone={ai.configured ? 'green' : 'amber'}>{ai.configured ? 'Configuré' : 'Non configuré'}</StatusPill>
      </header>

      <AdminCard>
        <div className="ad-ai-state">
          <span className="ad-ai-state__icon"><Bot size={30} aria-hidden="true" /></span>
          <div>
            <h2>{ai.configured ? 'Service IA configuré' : 'HUMANET AI n’est pas configuré'}</h2>
            <p>{ai.configured ? 'Le service est configuré. Aucune interface conversationnelle n’est encore disponible dans ce centre.' : ai.reason}</p>
            {!ai.configured && (
              <p className="ad-muted">
                Aucun champ de saisie, aucune suggestion automatique et aucune réponse ne sont affichés, car aucune IA n’est connectée. Le fonctionnement n’est pas simulé.
              </p>
            )}
          </div>
        </div>
        <div className="ad-subblock">
          <h3>Garde-fous prévus pour l’assistant</h3>
          <ul className="ad-bullets">
            <li>L’assistant hérite des permissions de l’administrateur connecté et ne consulte jamais de données interdites à ce rôle.</li>
            <li>Les données sont lues uniquement via des services contrôlés, jamais par un accès libre à la base.</li>
            <li>Les faits, estimations et informations indisponibles sont distingués ; une donnée absente est signalée comme non disponible.</li>
            <li>Toute action sensible exige une approbation humaine explicite.</li>
            <li>Il ne peut pas valider seul un paiement, modifier une commission, suspendre un membre, attribuer un grade, créer un administrateur ou modifier ses propres permissions.</li>
            <li>Les requêtes et actions sont journalisées selon les règles de confidentialité.</li>
          </ul>
        </div>
      </AdminCard>
    </div>
  )
}

function isWithinPeriod(value: string | null | undefined, since: number) {
  if (!value) return false
  const time = new Date(value).getTime()
  return !Number.isNaN(time) && time >= since
}

export function AdminReportsView({
  snapshot, days, onDaysChange,
}: {
  snapshot: AdminSnapshot
  days: number
  onDaysChange: (days: number) => void
}) {
  const permissions = new Set(snapshot.admin.permissions)
  const can = (permission: AdminPermission) => permissions.has(permission)
  const since = useMemo(() => new Date(daysAgoIso(days)).getTime(), [days])
  const hasExport = can('reports.export')

  const newMembers = snapshot.members.filter((member) => isWithinPeriod(member.createdAt, since))
  const newApplications = snapshot.applications.filter((application) => isWithinPeriod(application.submittedAt, since))
  const decisions = snapshot.applications.flatMap((application) => application.history.filter((entry) => isWithinPeriod(entry.changedAt, since)))
  const newProjects = snapshot.projects.filter((project) => isWithinPeriod(project.createdAt, since))
  const periodAudit = snapshot.audit.filter((entry) => isWithinPeriod(entry.occurredAt, since))
  const deniedAudit = periodAudit.filter((entry) => entry.outcome === 'denied')
  const funnel = snapshot.dashboard?.funnel

  const metrics = [
    {
      key: 'members',
      label: 'Nouveaux membres',
      value: can('members.view') ? String(newMembers.length) : 'Non accessible',
      detail: can('members.view') ? `${snapshot.members.length} membre${snapshot.members.length > 1 ? 's' : ''} au total` : 'Permission requise',
      available: can('members.view'),
    },
    {
      key: 'active-members',
      label: 'Membres actifs',
      value: can('members.view') ? String(snapshot.members.filter((member) => !member.suspendedAt).length) : 'Non accessible',
      detail: can('members.view') ? `${snapshot.members.filter((member) => member.suspendedAt).length} suspendu(s)` : 'Permission requise',
      available: can('members.view'),
    },
    {
      key: 'applications',
      label: 'Nouvelles candidatures',
      value: can('applications.view') ? String(newApplications.length) : 'Non accessible',
      detail: can('applications.view') ? `${snapshot.applications.length} dossier(s) au total` : 'Permission requise',
      available: can('applications.view'),
    },
    {
      key: 'pending',
      label: 'Candidatures en attente',
      value: can('applications.view') ? String(funnel?.pending ?? snapshot.applications.filter((application) => application.status === 'soumise' || application.status === 'en_cours').length) : 'Non accessible',
      detail: can('applications.view') ? `${funnel?.accepted ?? 0} admise(s) · ${funnel?.refused ?? 0} non retenue(s)` : 'Permission requise',
      available: can('applications.view'),
    },
    {
      key: 'decisions',
      label: 'Décisions enregistrées sur la période',
      value: can('applications.view') ? String(decisions.length) : 'Non accessible',
      detail: can('applications.view') ? `${decisions.filter((entry) => entry.newStatus === 'acceptee').length} admission(s)` : 'Permission requise',
      available: can('applications.view'),
    },
    {
      key: 'projects',
      label: 'Nouveaux projets',
      value: can('projects.view') ? String(newProjects.length) : 'Non accessible',
      detail: can('projects.view') ? `${snapshot.projects.length} projet(s) au total` : 'Permission requise',
      available: can('projects.view'),
    },
    {
      key: 'stages',
      label: 'Étapes PDHF validées',
      value: can('pdhf.view') ? String(funnel?.stages ?? 0) : 'Non accessible',
      detail: can('pdhf.view') ? 'Total actuel des validations' : 'Permission requise',
      available: can('pdhf.view'),
    },
    {
      key: 'finance',
      label: 'Module financier',
      value: can('finance.view') ? (snapshot.finance?.configured ? 'Configuré' : 'Non configuré') : 'Non accessible',
      detail: can('finance.view') ? (snapshot.finance?.reason ?? '') : 'Permission requise',
      available: can('finance.view'),
    },
    {
      key: 'ecosystem',
      label: 'Portails configurés',
      value: can('ecosystem.view') ? `${snapshot.ecosystem.filter((entry) => entry.configured).length} / ${snapshot.ecosystem.length}` : 'Non accessible',
      detail: can('ecosystem.view') ? `${snapshot.ecosystem.reduce((sum, entry) => sum + entry.activity, 0)} activité(s) enregistrée(s)` : 'Permission requise',
      available: can('ecosystem.view'),
    },
    {
      key: 'security',
      label: 'Accès refusés (audit)',
      value: can('audit.view') ? String(deniedAudit.length) : 'Non accessible',
      detail: can('audit.view') ? `${periodAudit.length} événement(s) d’audit sur la période` : 'Permission requise',
      available: can('audit.view'),
    },
  ]

  const exportMembers = () => {
    if (!hasExport || !can('members.view')) return
    downloadCsv(`humanet-membres-${days}j.csv`, [
      ['HUMANET ID', 'Prénom', 'Nom', 'E-mail', 'Téléphone', 'Naissance', 'Pays', 'Ville', 'Inscription', 'Statut', 'Grade', 'Candidature', 'Accès', 'Étapes PDHF', 'Projets', 'Parrain'],
      ...newMembers.map((member) => [
        member.humanetId, member.firstName, member.lastName, member.email, member.phone, member.birthDate,
        member.country, member.city, member.createdAt, member.suspendedAt ? 'Suspendu' : 'Actif', member.grade,
        member.applicationStatus ?? 'Aucune', member.access.join(' / '), `${member.stages.length}/11`, member.projectsCount,
        member.sponsor ? `${member.sponsor.firstName} ${member.sponsor.lastName}` : '',
      ]),
    ])
  }

  const exportApplications = () => {
    if (!hasExport || !can('applications.view')) return
    downloadCsv(`humanet-candidatures-${days}j.csv`, [
      ['HUMANET ID', 'Prénom', 'Nom', 'E-mail', 'Téléphone', 'Pays', 'Ville', 'Statut', 'Dépôt', 'Étapes PDHF', 'Accès', 'Notes internes'],
      ...newApplications.map((application) => [
        application.humanetId, application.firstName, application.lastName, application.email, application.phone,
        application.country, application.city, applicationStatusLabels[application.status], application.submittedAt,
        `${application.stages.length}/11`, application.access.join(' / '), application.notes.length,
      ]),
    ])
  }

  const exportAudit = () => {
    if (!hasExport || !can('audit.view')) return
    downloadCsv(`humanet-audit-${days}j.csv`, [
      ['Date', 'Acteur', 'E-mail', 'Action', 'Ressource', 'Résultat', 'Détails'],
      ...periodAudit.map((entry) => [
        entry.occurredAt, entry.actorName, entry.actorEmail ?? '', auditActionLabel(entry.action),
        `${entry.resourceType}${entry.resourceId ? ` : ${entry.resourceId}` : ''}`, entry.outcome, formatDetails(entry.details),
      ]),
    ])
  }

  const exportSummary = () => {
    if (!hasExport) return
    downloadCsv(`humanet-synthese-${days}j.csv`, [
      ['Rapport de synthèse HUMANET FOUNDATION', `Période : ${days === 365 ? '12 derniers mois' : `${days} derniers jours`}`],
      ['Indicateur', 'Valeur', 'Détail'],
      ...metrics.map((metric) => [metric.label, metric.value, metric.detail]),
      ['Généré le', formatDateTime(snapshot.generatedAt)],
    ])
  }

  return (
    <div className="ad-page">
      <header className="ad-page-head">
        <div>
          <span className="ad-eyebrow">Intelligence</span>
          <h1>Rapports</h1>
          <p>Synthèse réelle sur une période sélectionnée, avec exports contrôlés par les permissions.</p>
        </div>
        <div className="ad-actions ad-actions--wrap">
          <label className="ad-field ad-field--inline">
            <span>Période</span>
            <select className="ad-select" value={days} onChange={(event) => onDaysChange(Number(event.target.value))} aria-label="Période du rapport">
              <option value={7}>7 derniers jours</option>
              <option value={30}>30 derniers jours</option>
              <option value={90}>90 derniers jours</option>
              <option value={365}>12 derniers mois</option>
            </select>
          </label>
          <button className="ad-btn ad-btn--ghost" type="button" onClick={() => window.print()}>
            <Printer size={15} aria-hidden="true" /> Imprimer
          </button>
        </div>
      </header>

      <div className="ad-alert-strip ad-alert-strip--info">
        <BarChart3 size={17} aria-hidden="true" />
        <span>
          Rapport généré le {formatDateTimeSafe(snapshot.generatedAt)} · période : {days === 365 ? '12 derniers mois' : `${days} derniers jours`}
          {!hasExport && ' · export réservé aux rôles disposant de la permission d’export'}
        </span>
      </div>

      <div className="ad-mini-stats ad-mini-stats--grid">
        {metrics.map((metric) => (
          <div key={metric.key} className={metric.available ? '' : 'is-locked'}>
            <span>{metric.label}</span>
            <strong>{metric.value}</strong>
            <small>{metric.detail}</small>
          </div>
        ))}
      </div>

      {hasExport ? (
        <AdminCard title="Exports contrôlés" subtitle="Les fichiers CSV ne contiennent que les données réelles autorisées par votre rôle, filtrées sur la période.">
          <div className="ad-actions ad-actions--wrap">
            <button className="ad-btn ad-btn--primary" type="button" onClick={exportSummary} disabled={metrics.length === 0}>
              <Download size={15} aria-hidden="true" /> Synthèse (CSV)
            </button>
            <button className="ad-btn ad-btn--ghost" type="button" onClick={exportMembers} disabled={!can('members.view')} title={can('members.view') ? undefined : 'Permission membres requise'}>
              <FileText size={15} aria-hidden="true" /> Membres sur la période ({newMembers.length})
            </button>
            <button className="ad-btn ad-btn--ghost" type="button" onClick={exportApplications} disabled={!can('applications.view')} title={can('applications.view') ? undefined : 'Permission candidatures requise'}>
              <FileText size={15} aria-hidden="true" /> Candidatures sur la période ({newApplications.length})
            </button>
            <button className="ad-btn ad-btn--ghost" type="button" onClick={exportAudit} disabled={!can('audit.view')} title={can('audit.view') ? undefined : 'Permission audit requise'}>
              <ShieldCheck size={15} aria-hidden="true" /> Audit sur la période ({periodAudit.length})
            </button>
          </div>
          <p className="ad-inline-note"><Info size={13} aria-hidden="true" /> Chaque export ne contient aucune donnée interdite à votre rôle.</p>
        </AdminCard>
      ) : (
        <AdminCard>
          <p className="ad-inline-note"><Lock size={13} aria-hidden="true" /> Votre rôle peut consulter ce rapport mais pas exporter les fichiers. La permission « Exporter les rapports » est requise.</p>
        </AdminCard>
      )}
    </div>
  )
}
