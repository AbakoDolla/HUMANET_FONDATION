import { useMemo, useState } from 'react'
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BarChart3,
  BookOpen,
  Bot,
  CheckCircle2,
  Clock,
  Crown,
  Download,
  FileText,
  FolderKanban,
  Globe2,
  GraduationCap,
  Info,
  Lock,
  ShieldCheck,
  TrendingUp,
  Users,
} from 'lucide-react'

import {
  AdminCard,
  AdminEmpty,
  BarList,
  DonutChart,
  LineChart,
  Sparkline,
  StatusPill,
  chartColors,
  daysAgoIso,
  downloadCsv,
  formatDateTimeSafe,
  formatPercent,
  shortMonthLabel,
} from '@/components/admin/admin-ui'
import { adminViewPermissions, isAdminViewId, type AdminViewId } from '@/data/admin-nav'
import type { AdminPermission, AdminSnapshot } from '@/lib/admin-schema'
import { applicationStatusLabels } from '@/lib/member-format'
import { gradeLabels } from '@/data/badges'

type Can = (permission: AdminPermission) => boolean

function useCan(snapshot: AdminSnapshot): Can {
  return useMemo(
    () => (permission: AdminPermission) => snapshot.admin.permissions.includes(permission),
    [snapshot.admin.permissions],
  )
}

function KpiCard({
  icon: Icon, tone, label, value, note, href, spark, sparkTone,
}: {
  icon: typeof Users
  tone: string
  label: string
  value: string
  note: string
  href?: string
  spark?: number[]
  sparkTone?: string
}) {
  const content = (
    <>
      <span className={`ad-kpi__icon ad-kpi__icon--${tone}`}><Icon size={20} aria-hidden="true" /></span>
      <div className="ad-kpi__copy">
        <span>{label}</span>
        <strong>{value}</strong>
        <small>{note}</small>
      </div>
      {spark && spark.length > 0 && <Sparkline values={spark} color={sparkTone} />}
    </>
  )
  return href
    ? <a className="ad-kpi ad-kpi--link" href={`#${href}`}>{content}</a>
    : <div className="ad-kpi">{content}</div>
}

function activityIcon(type: string) {
  if (type === 'member') return Users
  if (type === 'application') return FileText
  if (type === 'decision') return CheckCircle2
  if (type === 'project') return FolderKanban
  if (type === 'program') return GraduationCap
  if (type === 'learning') return BookOpen
  return ShieldCheck
}

export function AdminDashboardView({
  snapshot, onOpenReport,
}: {
  snapshot: AdminSnapshot
  onOpenReport: (days: number) => void
}) {
  const can = useCan(snapshot)
  const dashboard = snapshot.dashboard
  const [period, setPeriod] = useState<6 | 12>(12)
  const [reportDays, setReportDays] = useState(30)
  const [reportGenerated, setReportGenerated] = useState(false)
  const fullName = `${snapshot.admin.firstName} ${snapshot.admin.lastName}`

  if (!dashboard) {
    return <AdminEmpty icon={Lock} title="Tableau de bord indisponible">Votre rôle ne donne pas accès aux indicateurs du tableau de bord.</AdminEmpty>
  }

  const { kpis, evolution, geography, grades, funnel, activity, alerts, ecosystem } = dashboard
  const points = evolution.slice(-period)
  const memberSeries = points.map((point) => ({ label: shortMonthLabel(point.month), value: point.members ?? 0 }))
  const totalMembersPeriod = points.reduce((sum, point) => sum + (point.members ?? 0), 0)
  const lastMonth = points[points.length - 1]
  const geoTotal = geography.reduce((sum, item) => sum + item.count, 0)
  const gradeSlices = grades.map((item, index) => ({
    label: gradeLabels[item.grade as keyof typeof gradeLabels] ?? item.grade,
    value: item.count,
    color: chartColors[index % chartColors.length],
  }))

  const funnelItems = [
    ...(funnel.members !== null ? [{ label: 'Inscriptions', value: funnel.members, color: '#1677FF' }] : []),
    ...(funnel.applications !== null ? [{ label: 'Candidatures', value: funnel.applications, color: '#7955E8' }] : []),
    ...(funnel.accepted !== null ? [{ label: 'Admissions', value: funnel.accepted, color: '#22C55E' }] : []),
  ]

  const reportSince = new Date(daysAgoIso(reportDays)).getTime()
  const reportMetrics: { label: string; value: string }[] = []
  if (can('members.view')) {
    reportMetrics.push({
      label: 'Nouveaux membres',
      value: String(snapshot.members.filter((member) => new Date(member.createdAt).getTime() >= reportSince).length),
    })
  } else {
    reportMetrics.push({ label: 'Nouveaux membres', value: 'Non accessible avec votre rôle' })
  }
  if (can('applications.view')) {
    reportMetrics.push({
      label: 'Nouvelles candidatures',
      value: String(snapshot.applications.filter((application) => new Date(application.submittedAt).getTime() >= reportSince).length),
    })
    reportMetrics.push({
      label: 'Candidatures en attente',
      value: String(funnel.pending ?? 0),
    })
    const decisions = snapshot.applications.reduce((sum, application) => sum + application.history.filter((entry) => new Date(entry.changedAt).getTime() >= reportSince).length, 0)
    reportMetrics.push({ label: 'Décisions enregistrées', value: String(decisions) })
  } else {
    reportMetrics.push({ label: 'Candidatures', value: 'Non accessible avec votre rôle' })
  }
  if (can('projects.view')) {
    reportMetrics.push({
      label: 'Projets créés',
      value: String(snapshot.projects.filter((project) => new Date(project.createdAt).getTime() >= reportSince).length),
    })
  } else {
    reportMetrics.push({ label: 'Projets créés', value: 'Non accessible avec votre rôle' })
  }
  if (can('pdhf.view')) {
    reportMetrics.push({ label: 'Étapes PDHF validées (total)', value: String(funnel.stages ?? 0) })
  }

  const exportSummary = () => {
    if (!can('reports.export')) return
    downloadCsv(`humanet-rapport-${reportDays}j.csv`, [
      ['Rapport HUMANET CONTROL', `Période : ${reportDays} derniers jours`],
      ['Indicateur', 'Valeur'],
      ...reportMetrics.map((metric) => [metric.label, metric.value]),
      ['Généré le', new Date().toISOString()],
    ])
  }

  return (
    <div className="ad-page">
      <section className="ad-banner" aria-labelledby="admin-banner-title">
        <div className="ad-banner__copy">
          <span className="ad-banner__eyebrow">HUMANET CONTROL · Centre de contrôle</span>
          <h1 id="admin-banner-title">
            Bonjour, {fullName} <Crown size={24} aria-label="Super Administrateur" />
          </h1>
          <p className="ad-banner__sub">Centre de contrôle et de supervision de HUMANET FOUNDATION</p>
          <p className="ad-banner__quote">« Ensemble, construisons un avenir plus grand. »</p>
        </div>
        <div className="ad-banner__visual" aria-hidden="true">
          <div className="ad-banner__orb">
            <span className="ad-banner__ring" />
            <span className="ad-banner__ring ad-banner__ring--2" />
            <img src="/assets/logos/humanet.png" alt="" width="84" height="63" />
          </div>
        </div>
        <div className="ad-banner__brand">
          <strong>HUMANET<br />FOUNDATION</strong>
          <span>Innover • Connecter • Bâtir.</span>
        </div>
      </section>

      {alerts.length > 0 && (
        <div className="ad-alert-strip" role="status">
          <AlertTriangle size={17} aria-hidden="true" />
          <span>{alerts.length} alerte{alerts.length > 1 ? 's' : ''} importante{alerts.length > 1 ? 's' : ''} à traiter dans le tableau de bord.</span>
        </div>
      )}

      <div className="ad-kpis">
        <KpiCard
          icon={Users}
          tone="blue"
          label="Membres inscrits"
          value={kpis.membersTotal === null ? '—' : String(kpis.membersTotal)}
          note={kpis.membersTotal === null ? 'Permission requise' : `${kpis.membersSuspended ?? 0} suspendu${(kpis.membersSuspended ?? 0) > 1 ? 's' : ''}`}
          href={can('members.view') ? 'membres' : undefined}
          spark={can('members.view') ? evolution.map((point) => point.members ?? 0) : undefined}
          sparkTone="#1677FF"
        />
        <KpiCard
          icon={CheckCircle2}
          tone="green"
          label="Membres actifs"
          value={kpis.membersActive === null ? '—' : String(kpis.membersActive)}
          note={kpis.membersActive === null ? 'Permission requise' : `${formatPercent(kpis.membersActive, kpis.membersTotal ?? 0)} des inscrits`}
          href={can('members.view') ? 'membres' : undefined}
          spark={can('members.view') ? evolution.map((point) => point.members ?? 0) : undefined}
          sparkTone="#22C55E"
        />
        <KpiCard
          icon={FileText}
          tone="amber"
          label="Candidatures en attente"
          value={kpis.applicationsPending === null ? '—' : String(kpis.applicationsPending)}
          note={kpis.applicationsPending === null ? 'Permission requise' : `${funnel.applications ?? 0} dossier${(funnel.applications ?? 0) > 1 ? 's' : ''} au total`}
          href={can('applications.view') ? 'candidatures' : undefined}
          spark={can('applications.view') ? evolution.map((point) => point.applications ?? 0) : undefined}
          sparkTone="#E5B43C"
        />
        <KpiCard
          icon={GraduationCap}
          tone="violet"
          label="Participants PDHF"
          value={kpis.pdhfParticipants === null ? '—' : String(kpis.pdhfParticipants)}
          note={kpis.pdhfParticipants === null ? 'Permission requise' : 'Candidatures acceptées'}
          href={can('pdhf.view') ? 'pdhf' : undefined}
          spark={can('applications.view') ? evolution.map((point) => point.applications ?? 0) : undefined}
          sparkTone="#7955E8"
        />
        <KpiCard
          icon={FolderKanban}
          tone="cyan"
          label="Projets enregistrés"
          value={kpis.projectsTotal === null ? '—' : String(kpis.projectsTotal)}
          note={kpis.projectsTotal === null ? 'Permission requise' : `${funnel.stages ?? 0} étape${(funnel.stages ?? 0) > 1 ? 's' : ''} PDHF validée${(funnel.stages ?? 0) > 1 ? 's' : ''}`}
          href={can('projects.view') ? 'projets' : undefined}
          spark={can('projects.view') ? evolution.map((point) => point.projects ?? 0) : undefined}
          sparkTone="#19C9F5"
        />
      </div>

      <div className="ad-grid ad-grid--top">
        <AdminCard
          className="ad-span-2"
          title="Évolution des inscriptions"
          subtitle={can('members.view') ? `${totalMembersPeriod} nouvelle${totalMembersPeriod > 1 ? 's' : ''} inscription${totalMembersPeriod > 1 ? 's' : ''} sur la période` : 'Permission requise pour les inscriptions'}
          action={(
            <select className="ad-select" value={period} onChange={(event) => setPeriod(Number(event.target.value) as 6 | 12)} aria-label="Période du graphique">
              <option value={6}>6 derniers mois</option>
              <option value={12}>12 derniers mois</option>
            </select>
          )}
        >
          {can('members.view') && memberSeries.some((point) => point.value > 0) ? (
            <>
              <LineChart points={memberSeries} color="#19C9F5" />
              {lastMonth && (
                <p className="ad-chart__note">
                  <TrendingUp size={14} aria-hidden="true" /> Dernier mois ({shortMonthLabel(lastMonth.month)}) : {lastMonth.members ?? 0} inscription{(lastMonth.members ?? 0) > 1 ? 's' : ''}
                </p>
              )}
            </>
          ) : (
            <AdminEmpty icon={BarChart3} title={can('members.view') ? 'Aucune inscription sur la période' : 'Données non accessibles'}>
              {can('members.view') ? 'Les inscriptions réelles apparaîtront ici dès qu’un membre sera créé.' : 'Votre rôle ne donne pas accès aux données des membres.'}
            </AdminEmpty>
          )}
        </AdminCard>

        <AdminCard title="Répartition des membres" subtitle="Par pays">
          {geography.length > 0 ? (
            <div className="ad-donut-wrap">
              <DonutChart
                slices={geography.map((item, index) => ({ label: item.country, value: item.count, color: chartColors[index % chartColors.length] }))}
                centerValue={geoTotal}
                centerLabel="Total"
              />
              <ul className="ad-legend">
                {geography.slice(0, 6).map((item, index) => (
                  <li key={item.country}>
                    <i style={{ background: chartColors[index % chartColors.length] }} />
                    <span>{item.country}</span>
                    <strong>{formatPercent(item.count, geoTotal)}</strong>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <AdminEmpty icon={Globe2} title="Aucune donnée géographique">Les pays des membres apparaîtront ici après les premières inscriptions.</AdminEmpty>
          )}
        </AdminCard>

        <AdminCard title="Portails de l’écosystème" subtitle="SAVE, COPRO-HI, SCI-DI et plus">
          {ecosystem.length > 0 ? (
            <div className="ad-eco-grid">
              {ecosystem.map((entry) => {
                const target: AdminViewId | null = entry.slug === 'save' || entry.slug === 'sci-di'
                  ? (can('formations.view') ? 'formations' : null)
                  : entry.slug === 'copro-ai'
                    ? (can('projects.view') ? 'projets' : null)
                    : (can('ecosystem.view') ? 'ecosysteme' : null)
                const inner = (
                  <>
                    <span className={`ad-eco-tile${entry.configured ? ' is-on' : ''}`}>{entry.name.slice(0, 4).replace('+', '')}</span>
                    <strong>{entry.name}</strong>
                    <small>{entry.configured ? `${entry.activity} activité${entry.activity > 1 ? 's' : ''}` : 'Non configuré'}</small>
                  </>
                )
                return target
                  ? <a key={entry.slug} className="ad-eco-mini" href={`#${target}`}>{inner}</a>
                  : <div key={entry.slug} className="ad-eco-mini is-disabled">{inner}</div>
              })}
            </div>
          ) : (
            <AdminEmpty icon={Globe2} title="Portails non accessibles">Votre rôle ne donne pas accès au module Écosystème.</AdminEmpty>
          )}
        </AdminCard>
      </div>

      <div className="ad-grid ad-grid--mid">
        <AdminCard
          title="Activité récente"
          subtitle="Événements réels enregistrés"
          action={<a className="ad-link" href="#activite">Voir tout <ArrowRight size={14} aria-hidden="true" /></a>}
        >
          {activity.length > 0 ? (
            <ol className="ad-timeline">
              {activity.slice(0, 6).map((item) => {
                const Icon = activityIcon(item.type)
                const viewId = isAdminViewId(item.view) ? item.view : null
                const allowed = viewId ? can(adminViewPermissions[viewId]) : false
                return (
                  <li key={item.id}>
                    <span className={`ad-timeline__icon is-${item.type}`}><Icon size={15} aria-hidden="true" /></span>
                    <div>
                      <span className="ad-timeline__date"><Clock size={12} aria-hidden="true" /> {formatDateTimeSafe(item.date)}</span>
                      <strong>{item.title}</strong>
                      <small>{item.detail}</small>
                    </div>
                    {allowed && viewId && <a className="ad-link" href={`#${viewId}`} aria-label={`Ouvrir ${item.title}`}>Ouvrir</a>}
                  </li>
                )
              })}
            </ol>
          ) : (
            <AdminEmpty icon={Activity} title="Aucune activité">Les inscriptions, candidatures, décisions et projets apparaîtront ici.</AdminEmpty>
          )}
        </AdminCard>

        <AdminCard title="Répartition par grades" subtitle="Grades réels calculés par la plateforme">
          {gradeSlices.length > 0 ? (
            <div className="ad-donut-wrap">
              <DonutChart slices={gradeSlices} centerValue={geoTotal} centerLabel="Membres" />
              <BarList items={gradeSlices} />
            </div>
          ) : (
            <AdminEmpty icon={GraduationCap} title="Aucun grade à afficher">Les grades seront calculés à partir des candidatures, étapes et accès réels.</AdminEmpty>
          )}
        </AdminCard>
      </div>

      <div className="ad-grid ad-grid--bottom">
        <AdminCard title="Comparaison candidatures / admissions / inscriptions" subtitle="Volumes réels actuels">
          {funnelItems.some((item) => item.value > 0) ? (
            <>
              <BarList items={funnelItems} />
              {can('applications.view') && (
                <p className="ad-chart__note">
                  <Info size={14} aria-hidden="true" /> {applicationStatusLabels.soumise} : {funnel.pending ?? 0} · Acceptées : {funnel.accepted ?? 0} · Non retenues : {funnel.refused ?? 0}
                </p>
              )}
            </>
          ) : (
            <AdminEmpty icon={BarChart3} title={funnelItems.length === 0 ? 'Données non accessibles' : 'Aucune donnée à comparer'}>
              {funnelItems.length === 0 ? 'Votre rôle ne donne pas accès aux volumes de membres ou de candidatures.' : 'Aucune candidature n’a encore été enregistrée.'}
            </AdminEmpty>
          )}
        </AdminCard>

        <AdminCard
          title="Alertes importantes"
          subtitle="Issues des données réelles"
          action={alerts.length > 0 ? <span className="ad-count-badge">{alerts.length}</span> : undefined}
        >
          {alerts.length > 0 ? (
            <ul className="ad-alerts">
              {alerts.map((alert) => (
                <li key={alert.id} className={`is-${alert.severity}`}>
                  <AlertTriangle size={16} aria-hidden="true" />
                  <div>
                    <strong>{alert.title}</strong>
                    <small>{alert.detail}</small>
                  </div>
                  <a className="ad-link" href={`#${alert.view}`}>Traiter</a>
                </li>
              ))}
            </ul>
          ) : (
            <AdminEmpty icon={CheckCircle2} title="Aucune alerte active">Aucune candidature en attente, aucun incident de sécurité et aucune échéance en retard.</AdminEmpty>
          )}
        </AdminCard>

        <AdminCard title="Rapport rapide" subtitle="Synthèse sur une période réelle">
          <div className="ad-report-quick">
            <label className="ad-field">
              <span>Période</span>
              <select
                className="ad-select"
                value={reportDays}
                onChange={(event) => { setReportDays(Number(event.target.value)); setReportGenerated(false) }}
              >
                <option value={7}>7 derniers jours</option>
                <option value={30}>30 derniers jours</option>
                <option value={90}>90 derniers jours</option>
                <option value={365}>12 derniers mois</option>
              </select>
            </label>
            <button className="ad-btn ad-btn--primary" type="button" onClick={() => setReportGenerated(true)}>
              <BarChart3 size={16} aria-hidden="true" /> Générer
            </button>
          </div>
          {reportGenerated && (
            <div className="ad-report-result">
              <ul>
                {reportMetrics.map((metric) => (
                  <li key={metric.label}><span>{metric.label}</span><strong>{metric.value}</strong></li>
                ))}
              </ul>
              <div className="ad-actions">
                {can('reports.view') && (
                  <button className="ad-btn ad-btn--ghost ad-btn--small" type="button" onClick={() => onOpenReport(reportDays)}>
                    Ouvrir dans Rapports <ArrowRight size={14} aria-hidden="true" />
                  </button>
                )}
                {can('reports.export') && (
                  <button className="ad-btn ad-btn--ghost ad-btn--small" type="button" onClick={exportSummary}>
                    <Download size={14} aria-hidden="true" /> CSV
                  </button>
                )}
              </div>
            </div>
          )}
          {!reportGenerated && <p className="ad-muted">Le rapport est calculé uniquement à partir des données réelles auxquelles votre rôle donne accès.</p>}
        </AdminCard>
      </div>

      <div className="ad-grid ad-grid--assistant">
        <AdminCard title="HUMANET AI" subtitle="Assistant d’analyse et de rapport" action={<StatusPill tone="violet">Nouveau</StatusPill>}>
          {snapshot.ai === null ? (
            <AdminEmpty icon={Lock} title="HUMANET AI non accessible">Votre rôle ne donne pas accès au module HUMANET AI.</AdminEmpty>
          ) : snapshot.ai.configured ? (
            <AdminEmpty icon={Bot} title="Service IA configuré" action={<a className="ad-btn ad-btn--primary ad-btn--small" href="#humanet-ai">Ouvrir HUMANET AI</a>}>
              Le service est configuré. Ouvrez le module dédié pour l’utiliser.
            </AdminEmpty>
          ) : (
            <AdminEmpty icon={Bot} title="HUMANET AI n’est pas configuré">
              {snapshot.ai.reason} Aucune conversation n’est simulée. Les garde-fous prévus sont détaillés dans le module HUMANET AI.
            </AdminEmpty>
          )}
        </AdminCard>
        <AdminCard title="État des modules" subtitle="Disponibilité réelle des services">
          <ul className="ad-status-list">
            <li><span>Portail membre</span><StatusPill tone={snapshot.settings?.portalOpen ? 'green' : 'slate'}>{snapshot.settings ? (snapshot.settings.portalOpen ? 'Ouvert' : 'Fermé') : 'Non accessible'}</StatusPill></li>
            <li><span>Ressources de formation</span><StatusPill tone={(snapshot.learning?.resources.length ?? 0) > 0 ? 'green' : 'slate'}>{snapshot.learning ? `${snapshot.learning.resources.filter((resource) => !resource.withdrawnAt).length} active${snapshot.learning.resources.filter((resource) => !resource.withdrawnAt).length > 1 ? 's' : ''}` : 'Non accessible'}</StatusPill></li>
            <li><span>Module financier</span><StatusPill tone={snapshot.finance?.configured ? 'green' : 'amber'}>{snapshot.finance === null ? 'Non accessible' : snapshot.finance.configured ? 'Configuré' : 'Non configuré'}</StatusPill></li>
            <li><span>HUMANET AI</span><StatusPill tone={snapshot.ai?.configured ? 'green' : 'amber'}>{snapshot.ai === null ? 'Non accessible' : snapshot.ai.configured ? 'Configuré' : 'Non configuré'}</StatusPill></li>
          </ul>
        </AdminCard>
      </div>
    </div>
  )
}

export function AdminAnalyticsView({ snapshot }: { snapshot: AdminSnapshot }) {
  const can = useCan(snapshot)
  const dashboard = snapshot.dashboard
  const [period, setPeriod] = useState<6 | 12>(12)
  const [metric, setMetric] = useState<'members' | 'applications' | 'projects'>('members')

  if (!dashboard) {
    return <AdminEmpty icon={Lock} title="Analytics indisponible">Votre rôle ne donne pas accès aux statistiques.</AdminEmpty>
  }

  const { evolution, geography, grades, funnel } = dashboard
  const points = evolution.slice(-period)
  const metricLabel = metric === 'members' ? 'Inscriptions' : metric === 'applications' ? 'Candidatures' : 'Projets'
  const metricAllowed = metric === 'members' ? can('members.view') : metric === 'applications' ? can('applications.view') : can('projects.view')
  const series = points.map((point) => ({ label: shortMonthLabel(point.month), value: point[metric] ?? 0 }))
  const total = series.reduce((sum, point) => sum + point.value, 0)
  const geoTotal = geography.reduce((sum, item) => sum + item.count, 0)
  const gradeSlices = grades.map((item, index) => ({
    label: gradeLabels[item.grade as keyof typeof gradeLabels] ?? item.grade,
    value: item.count,
    color: chartColors[index % chartColors.length],
  }))
  const funnelItems = [
    ...(funnel.members !== null ? [{ label: 'Inscriptions', value: funnel.members, color: '#1677FF' }] : []),
    ...(funnel.applications !== null ? [{ label: 'Candidatures', value: funnel.applications, color: '#7955E8' }] : []),
    ...(funnel.accepted !== null ? [{ label: 'Admissions', value: funnel.accepted, color: '#22C55E' }] : []),
  ]

  return (
    <div className="ad-page">
      <header className="ad-page-head">
        <div>
          <span className="ad-eyebrow">Overview</span>
          <h1>Analytics</h1>
          <p>Analyses calculées à partir des données réelles de la plateforme.</p>
        </div>
      </header>

      <AdminCard
        title={`Évolution — ${metricLabel}`}
        subtitle={metricAllowed ? `${total} sur ${period} mois · unité : nombre d’enregistrements` : 'Permission requise pour cette métrique'}
        action={(
          <div className="ad-actions">
            <select className="ad-select" value={metric} onChange={(event) => setMetric(event.target.value as 'members' | 'applications' | 'projects')} aria-label="Métrique">
              <option value="members">Inscriptions</option>
              <option value="applications">Candidatures</option>
              <option value="projects">Projets</option>
            </select>
            <select className="ad-select" value={period} onChange={(event) => setPeriod(Number(event.target.value) as 6 | 12)} aria-label="Période">
              <option value={6}>6 mois</option>
              <option value={12}>12 mois</option>
            </select>
          </div>
        )}
      >
        {metricAllowed ? (
          series.some((point) => point.value > 0) ? (
            <LineChart points={series} color={metric === 'members' ? '#19C9F5' : metric === 'applications' ? '#7955E8' : '#E5B43C'} />
          ) : (
            <AdminEmpty icon={BarChart3} title="Aucune donnée sur la période">Aucun enregistrement réel pour cette métrique sur les mois sélectionnés.</AdminEmpty>
          )
        ) : (
          <AdminEmpty icon={Lock} title="Métrique non accessible">Votre rôle ne donne pas accès à cette série de données.</AdminEmpty>
        )}
        {metricAllowed && series.length > 0 && (
          <details className="ad-details">
            <summary>Voir les valeurs mensuelles</summary>
            <div className="ad-table-wrap">
              <table className="ad-table">
                <thead><tr><th>Mois</th><th>{metricLabel}</th></tr></thead>
                <tbody>
                  {series.map((point) => <tr key={point.label}><td>{point.label}</td><td>{point.value}</td></tr>)}
                </tbody>
              </table>
            </div>
          </details>
        )}
      </AdminCard>

      <div className="ad-grid ad-grid--two">
        <AdminCard title="Répartition géographique" subtitle="Par pays déclaré">
          {geography.length > 0 ? (
            <>
              <div className="ad-donut-wrap">
                <DonutChart
                  slices={geography.map((item, index) => ({ label: item.country, value: item.count, color: chartColors[index % chartColors.length] }))}
                  centerValue={geoTotal}
                  centerLabel="Membres"
                />
                <BarList items={geography.map((item, index) => ({ label: item.country, value: item.count, color: chartColors[index % chartColors.length] }))} />
              </div>
            </>
          ) : (
            <AdminEmpty icon={Globe2} title={can('members.view') ? 'Aucune donnée géographique' : 'Données non accessibles'}>
              {can('members.view') ? 'Les pays des membres apparaîtront ici.' : 'Votre rôle ne donne pas accès aux membres.'}
            </AdminEmpty>
          )}
        </AdminCard>

        <AdminCard title="Répartition par grades" subtitle="Grades calculés par les règles existantes">
          {gradeSlices.length > 0 ? (
            <div className="ad-donut-wrap">
              <DonutChart slices={gradeSlices} centerValue={geoTotal} centerLabel="Membres" />
              <BarList items={gradeSlices} />
            </div>
          ) : (
            <AdminEmpty icon={GraduationCap} title="Aucun grade à afficher">Aucune donnée réelle disponible.</AdminEmpty>
          )}
        </AdminCard>
      </div>

      <div className="ad-grid ad-grid--two">
        <AdminCard title="Comparaison candidatures / admissions / inscriptions" subtitle="Volumes réels actuels">
          {funnelItems.some((item) => item.value > 0) ? (
            <>
              <BarList items={funnelItems} />
              <dl className="ad-defs">
                <div><dt>Candidatures en attente</dt><dd>{funnel.pending ?? '—'}</dd></div>
                <div><dt>Candidatures acceptées</dt><dd>{funnel.accepted ?? '—'}</dd></div>
                <div><dt>Candidatures non retenues</dt><dd>{funnel.refused ?? '—'}</dd></div>
                <div><dt>Étapes PDHF validées</dt><dd>{funnel.stages ?? '—'}</dd></div>
              </dl>
            </>
          ) : (
            <AdminEmpty icon={BarChart3} title="Aucune donnée à comparer">Les volumes apparaîtront avec les premières inscriptions et candidatures.</AdminEmpty>
          )}
        </AdminCard>

        <AdminCard title="Évolution des projets et de l’activité" subtitle="Créations de projets par mois">
          {can('projects.view') ? (
            evolution.some((point) => (point.projects ?? 0) > 0) ? (
              <BarList items={evolution.slice(-6).map((point) => ({ label: shortMonthLabel(point.month), value: point.projects ?? 0 }))} />
            ) : (
              <AdminEmpty icon={FolderKanban} title="Aucun projet enregistré">Les créations de projets apparaîtront ici.</AdminEmpty>
            )
          ) : (
            <AdminEmpty icon={Lock} title="Données non accessibles">Votre rôle ne donne pas accès aux projets.</AdminEmpty>
          )}
        </AdminCard>
      </div>
    </div>
  )
}

export function AdminActivityView({ snapshot }: { snapshot: AdminSnapshot }) {
  const can = useCan(snapshot)
  const activity = snapshot.dashboard?.activity ?? []
  const [type, setType] = useState('all')
  const [search, setSearch] = useState('')
  const typeLabels: Record<string, string> = {
    member: 'Inscriptions',
    application: 'Candidatures',
    decision: 'Décisions',
    project: 'Projets',
    program: 'PDHF',
    learning: 'Formations & annonces',
    system: 'Administration',
  }
  const filtered = activity.filter((item) => {
    if (type !== 'all' && item.type !== type) return false
    const term = search.trim().toLowerCase()
    if (!term) return true
    return item.title.toLowerCase().includes(term) || item.detail.toLowerCase().includes(term)
  })
  const availableTypes = [...new Set(activity.map((item) => item.type))]

  return (
    <div className="ad-page">
      <header className="ad-page-head">
        <div>
          <span className="ad-eyebrow">Overview</span>
          <h1>Activité récente</h1>
          <p>Chronologie des événements réels : inscriptions, candidatures, décisions, validations, projets et publications.</p>
        </div>
      </header>

      <AdminCard
        title={`${filtered.length} événement${filtered.length > 1 ? 's' : ''}`}
        subtitle="Les 80 événements les plus récents auxquels votre rôle donne accès"
        action={(
          <div className="ad-actions">
            <input className="ad-input" type="search" placeholder="Rechercher…" value={search} onChange={(event) => setSearch(event.target.value)} aria-label="Rechercher dans l’activité" />
            <select className="ad-select" value={type} onChange={(event) => setType(event.target.value)} aria-label="Type d’événement">
              <option value="all">Tous les types</option>
              {availableTypes.map((item) => <option key={item} value={item}>{typeLabels[item] ?? item}</option>)}
            </select>
          </div>
        )}
      >
        {filtered.length > 0 ? (
          <ol className="ad-timeline ad-timeline--full">
            {filtered.map((item) => {
              const Icon = activityIcon(item.type)
              const viewId = isAdminViewId(item.view) ? item.view : null
              const allowed = viewId ? can(adminViewPermissions[viewId]) : false
              return (
                <li key={item.id}>
                  <span className={`ad-timeline__icon is-${item.type}`}><Icon size={15} aria-hidden="true" /></span>
                  <div>
                    <span className="ad-timeline__date"><Clock size={12} aria-hidden="true" /> {formatDateTimeSafe(item.date)} · {typeLabels[item.type] ?? item.type}</span>
                    <strong>{item.title}</strong>
                    <small>{item.detail}</small>
                  </div>
                  {allowed && viewId && <a className="ad-link" href={`#${viewId}`}>Ouvrir</a>}
                </li>
              )
            })}
          </ol>
        ) : (
          <AdminEmpty icon={Activity} title="Aucun événement">
            {activity.length === 0 ? 'Aucune activité enregistrée pour le moment.' : 'Aucun événement ne correspond aux filtres.'}
          </AdminEmpty>
        )}
      </AdminCard>
    </div>
  )
}
