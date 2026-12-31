import { Link } from '@tanstack/react-router'
import {
  ArrowRight,
  Award,
  Bell,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Clock,
  FileText,
  FolderKanban,
  Lock,
  Megaphone,
  Network,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  UserRound,
  Wallet,
} from 'lucide-react'

import { accessLabels, buildEcosystem } from '@/data/member-ecosystem'
import { badgeCatalog, gradeLabels } from '@/data/badges'
import { participantJourney } from '@/data/program'
import type { WorkspaceLoadable, NetworkLoadable } from '@/lib/member-format'
import { formatLongDate, formatShortDate, initials } from '@/lib/member-format'
import type { Member } from '@/lib/member-schema'

const TOTAL_STAGES = 11

type ActivityItem = {
  id: string
  date: string
  title: string
  detail: string
  icon: typeof FileText
  tone: string
}

function buildActivity(member: Member, workspace: WorkspaceLoadable): ActivityItem[] {
  const items: ActivityItem[] = []
  if (member.application) {
    items.push({
      id: 'application',
      date: member.application.submittedAt,
      title: 'Candidature PDHF déposée',
      detail: 'Votre dossier a été transmis à la fondation.',
      icon: FileText,
      tone: 'blue',
    })
  }
  if (workspace.kind === 'ready') {
    for (const announcement of workspace.data.announcements) {
      items.push({
        id: `announcement-${announcement.id}`,
        date: announcement.publishedAt,
        title: announcement.title,
        detail: 'Annonce officielle publiée.',
        icon: Megaphone,
        tone: 'violet',
      })
    }
    for (const resource of workspace.data.resources) {
      items.push({
        id: `resource-${resource.id}`,
        date: resource.publishedAt,
        title: resource.title,
        detail: `Ressource ${resource.portal === 'save' ? 'SAVE' : 'SCI-DI'} publiée.`,
        icon: BookOpen,
        tone: 'cyan',
      })
    }
    for (const project of workspace.data.projects) {
      items.push({
        id: `project-${project.id}`,
        date: project.updatedAt,
        title: project.title,
        detail: 'Projet mis à jour.',
        icon: FolderKanban,
        tone: 'gold',
      })
    }
  }
  return items
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
    .slice(0, 5)
}

export function DashboardHome({
  member,
  network,
  workspace,
  busy,
  error,
  message,
  confirmation,
  onSubmitApplication,
  onRetry,
}: {
  member: Member
  network: NetworkLoadable
  workspace: WorkspaceLoadable
  busy: boolean
  error: string
  message: string
  confirmation: string | null
  onSubmitApplication: () => void
  onRetry: () => void
}) {
  const profile = member.profile
  const net = network.kind === 'ready' ? network.data : null
  const ws = workspace.kind === 'ready' ? workspace.data : null
  const status = member.application?.status ?? null
  const grade = net?.grade ?? null
  const earned = new Set(net?.badges ?? [])
  const direct = net?.generations[0]?.count ?? 0
  const validatedStages = ws?.stages.length ?? 0
  const progress = Math.round((validatedStages / TOTAL_STAGES) * 100)
  const nextStage = ws
    ? participantJourney.slice(0, TOTAL_STAGES).map((stage, index) => ({ ...stage, number: index + 1 })).find((stage) => !ws.stages.includes(stage.number))
    : null
  const ecosystem = buildEcosystem(ws)
  const activity = buildActivity(member, workspace)
  const today = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'full' }).format(new Date())

  const statutTitle = status === 'acceptee'
    ? (grade ? gradeLabels[grade] : 'Participant PDHF')
    : status === 'refusee' ? 'Non retenu' : 'Candidat'
  const statutNote = status === null
    ? 'Candidature à déposer'
    : status === 'soumise' ? 'En attente d’admission PDHF'
      : status === 'en_cours' ? 'Candidature en cours d’étude'
        : status === 'acceptee' ? 'Admis au PDHF' : 'Candidature non retenue'

  const previewBadges = [...badgeCatalog].sort((a, b) => Number(earned.has(b.id)) - Number(earned.has(a.id))).slice(0, 4)

  return (
    <div className="m-page">
      <header className="m-greeting">
        <div>
          <h1>Bonjour, {profile.firstName} <span aria-hidden="true">👋</span></h1>
          <p>Bienvenue dans votre espace membre HUMANET FOUNDATION · <span className="m-capitalize">{today}</span></p>
        </div>
        <div className="m-greeting__user">
          <a className="m-bell" href="#communications" aria-label="Voir les annonces officielles">
            <Bell size={19} aria-hidden="true" />
            {(ws?.announcements.length ?? 0) > 0 && <span>{ws?.announcements.length}</span>}
          </a>
          <Link className="m-user" to="/espace-membre" aria-label="Ouvrir mon profil">
            <span className="m-avatar" aria-hidden="true">
              {profile.photoUrl ? <img src={profile.photoUrl} alt="" /> : initials(profile.firstName, profile.lastName)}
            </span>
            <span className="m-user__copy">
              <strong>{profile.firstName} {profile.lastName}</strong>
              <small>HUMANET #{profile.humanetId}</small>
            </span>
            <ChevronRight size={16} aria-hidden="true" />
          </Link>
        </div>
      </header>

      {confirmation === 'ok' && (
        <div className="portal-feedback" role="status">Votre adresse électronique est confirmée. Bienvenue dans votre espace.</div>
      )}
      {error && <div className="portal-alert" role="alert">{error}</div>}
      {message && <div className="portal-feedback" role="status">{message}</div>}
      {network.kind === 'error' && (
        <div className="portal-alert" role="alert">
          {network.message} <button className="text-link" type="button" onClick={onRetry}>Réessayer</button>
        </div>
      )}
      {workspace.kind === 'error' && (
        <div className="portal-alert" role="alert">
          {workspace.message} <button className="text-link" type="button" onClick={onRetry}>Réessayer</button>
        </div>
      )}

      <section className="m-banner" aria-labelledby="banner-title">
        <div className="m-banner__copy">
          <span>HUMANET FOUNDATION</span>
          <h2 id="banner-title">Ensemble, construisons un avenir plus grand.</h2>
          <p>Innover • Connecter • Bâtir</p>
          <div className="m-banner__actions">
            <a className="button button--primary" href="#progression">Ma progression PDHF <ArrowRight size={16} aria-hidden="true" /></a>
            <a className="button m-button--glass" href="#ecosysteme">Explorer l’écosystème <ArrowRight size={16} aria-hidden="true" /></a>
          </div>
        </div>
        <div className="m-banner__words" aria-hidden="true">
          <span>Innover</span><span>Connecter</span><span>Bâtir</span>
        </div>
      </section>

      {!member.application && (
        <section className="m-card m-application-cta" aria-labelledby="application-cta-title">
          <div className="m-card__head">
            <div>
              <span className="m-eyebrow">Candidature PDHF</span>
              <h2 id="application-cta-title">Déposez votre candidature</h2>
              <p>Votre profil est prêt. Le dépôt ne vaut pas admission au programme : la fondation étudie chaque dossier.</p>
            </div>
          </div>
          <button className="button button--primary" type="button" onClick={onSubmitApplication} disabled={busy}>
            {busy ? 'Enregistrement…' : 'Déposer ma candidature'} <ArrowRight size={16} aria-hidden="true" />
          </button>
        </section>
      )}

      <div className="m-stats m-stats--five">
        <a className="m-stat m-stat--link" href="#progression">
          <span className="m-stat__icon m-stat__icon--blue"><UserRound size={19} aria-hidden="true" /></span>
          <div><span>Mon statut</span><strong>{statutTitle}</strong><small>{statutNote}</small></div>
        </a>
        <a className="m-stat m-stat--link" href="#transactions">
          <span className="m-stat__icon m-stat__icon--violet"><Wallet size={19} aria-hidden="true" /></span>
          <div><span>Ma tranche</span><strong>Non suivie</strong><small>Service financier fermé</small></div>
        </a>
        <a className="m-stat m-stat--link" href="#badges">
          <span className="m-stat__icon m-stat__icon--gold"><Award size={19} aria-hidden="true" /></span>
          <div><span>Mon niveau</span><strong>{grade ? gradeLabels[grade] : '—'}</strong><small>Grade actuel</small></div>
        </a>
        <a className="m-stat m-stat--link" href="#reseau">
          <span className="m-stat__icon m-stat__icon--cyan"><Network size={19} aria-hidden="true" /></span>
          <div><span>Mon réseau</span><strong>{net ? `${net.total} membre${net.total > 1 ? 's' : ''}` : '—'}</strong><small>{net ? `+${direct} filleul${direct > 1 ? 's' : ''} direct${direct > 1 ? 's' : ''}` : 'Chargement…'}</small></div>
        </a>
        <a className="m-stat m-stat--link" href="#badges">
          <span className="m-stat__icon m-stat__icon--green"><Sparkles size={19} aria-hidden="true" /></span>
          <div><span>Mes badges</span><strong>{earned.size} / {badgeCatalog.length}</strong><small>badges obtenus</small></div>
        </a>
      </div>

      <div className="m-grid m-grid--progression">
        <section className="m-card m-card--dark m-progress-card" aria-labelledby="dashboard-progress-title">
          <div className="m-card__head">
            <div>
              <span className="m-eyebrow m-eyebrow--light">Programme PDHF</span>
              <h2 id="dashboard-progress-title">Ma progression</h2>
            </div>
            <a className="m-pill-link" href="#progression">Voir les détails <ArrowRight size={14} aria-hidden="true" /></a>
          </div>

          {workspace.kind === 'loading' && <p className="m-dark-muted" role="status">Chargement de votre progression…</p>}

          <div className="m-progress-body">
            <div className="m-ring" style={{ background: `conic-gradient(var(--m-cyan) ${progress * 3.6}deg, oklch(1 0 0 / 0.12) 0deg)` }}>
              <div className="m-ring__inner">
                <strong>{workspace.kind === 'ready' ? `${progress}%` : '—'}</strong>
                <span>{validatedStages} / {TOTAL_STAGES} étapes</span>
              </div>
            </div>

            <div className="m-next-step">
              <span className="m-next-step__icon"><Sparkles size={18} aria-hidden="true" /></span>
              <div>
                <span className="m-eyebrow m-eyebrow--light">Prochaine étape</span>
                <strong>
                  {workspace.kind !== 'ready'
                    ? 'Progression en attente'
                    : nextStage ? nextStage.title : 'Toutes les étapes sont validées'}
                </strong>
                <p>
                  {workspace.kind !== 'ready'
                    ? 'Les étapes validées s’afficheront ici.'
                    : nextStage ? nextStage.description : 'Le service financier reste fermé.'}
                </p>
                <a className="button button--primary m-button--small" href="#progression">Voir ma progression <ArrowRight size={14} aria-hidden="true" /></a>
              </div>
            </div>
          </div>

          <ul className="m-tranches">
            {[
              { n: 1, label: 'Inscription', amount: '500 $' },
              { n: 2, label: 'Projets', amount: '1 000 $' },
              { n: 3, label: 'H-TRADE', amount: '1 000 $' },
            ].map((tranche) => (
              <li key={tranche.n}>
                <span className="m-tranche__dot"><Lock size={14} aria-hidden="true" /></span>
                <div>
                  <strong>Tranche {tranche.n} · {tranche.label}</strong>
                  <small>{tranche.amount} · suivi financier non activé</small>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section className="m-card m-card--blue" aria-labelledby="dashboard-network-title">
          <div className="m-card__head">
            <div>
              <span className="m-eyebrow m-eyebrow--light">Réseau</span>
              <h2 id="dashboard-network-title">Mon réseau en bref</h2>
            </div>
            <a className="m-pill-link" href="#reseau">Voir mon réseau <ArrowRight size={14} aria-hidden="true" /></a>
          </div>
          {net ? (
            <>
              <div className="m-network-brief">
                <strong>{net.total}</strong>
                <span>membre{net.total > 1 ? 's' : ''} dans le réseau</span>
              </div>
              <dl className="m-brief-list">
                <div><dt>Filleuls directs</dt><dd>{direct}</dd></div>
                <div><dt>Membres indirects</dt><dd>{net.total - direct}</dd></div>
                <div><dt>Générations actives</dt><dd>{net.generations.filter((generation) => generation.count > 0).length} / 9</dd></div>
                <div><dt>Code de parrainage</dt><dd className="m-code">{net.referralCode}</dd></div>
              </dl>
              <a className="button m-button--glass m-button--small" href="#reseau"><Network size={15} aria-hidden="true" /> Ouvrir la pyramide</a>
            </>
          ) : (
            <p className="m-dark-muted" role="status">{network.kind === 'loading' ? 'Chargement de votre réseau…' : 'Réseau indisponible.'}</p>
          )}
        </section>
      </div>

      <div className="m-grid m-grid--ecosystem">
        <section className="m-card" aria-labelledby="dashboard-ecosystem-title">
          <div className="m-card__head">
            <div>
              <span className="m-eyebrow">Écosystème</span>
              <h2 id="dashboard-ecosystem-title">Accès à mon écosystème</h2>
            </div>
            <a className="m-pill-link m-pill-link--dark" href="#ecosysteme">Tous les portails <ArrowRight size={14} aria-hidden="true" /></a>
          </div>
          <div className="m-eco-grid">
            {ecosystem.map((entry) => (
              <a
                key={entry.slug}
                className={`m-eco-tile m-eco-tile--${entry.access}`}
                href={entry.portalSlug ? `#portail/${entry.portalSlug}` : '#ecosysteme'}
              >
                <span className="m-eco-tile__logo">
                  {entry.logo ? <img src={entry.logo} alt="" loading="lazy" /> : <span aria-hidden="true">{entry.name.slice(0, 2)}</span>}
                </span>
                <strong>{entry.name}</strong>
                <small>{accessLabels[entry.access]}</small>
                {entry.access === 'open' ? <CheckCircle2 size={14} aria-hidden="true" /> : <Lock size={13} aria-hidden="true" />}
              </a>
            ))}
          </div>
        </section>

        <section className="m-card" aria-labelledby="dashboard-activity-title">
          <div className="m-card__head">
            <div>
              <span className="m-eyebrow">Suivi</span>
              <h2 id="dashboard-activity-title">Activité récente</h2>
            </div>
          </div>
          {activity.length === 0 ? (
            <p className="m-empty">
              {workspace.kind === 'loading' ? 'Chargement de votre activité…' : 'Aucune activité datée pour le moment.'}
            </p>
          ) : (
            <ul className="m-activity">
              {activity.map((item) => {
                const Icon = item.icon
                return (
                  <li key={item.id}>
                    <span className={`m-activity__icon m-activity__icon--${item.tone}`}><Icon size={16} aria-hidden="true" /></span>
                    <div>
                      <time dateTime={item.date}>{formatShortDate(item.date)}</time>
                      <strong>{item.title}</strong>
                      <small>{item.detail}</small>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      </div>

      <div className="m-grid m-grid--two">
        <section className="m-card" aria-labelledby="dashboard-badges-title">
          <div className="m-card__head">
            <div>
              <span className="m-eyebrow">Distinctions</span>
              <h2 id="dashboard-badges-title">Mes badges</h2>
            </div>
            <a className="m-pill-link m-pill-link--dark" href="#badges">Tous les badges <ArrowRight size={14} aria-hidden="true" /></a>
          </div>
          <ul className="m-badge-preview">
            {previewBadges.map((badge) => {
              const Icon = badge.icon
              const owned = earned.has(badge.id)
              return (
                <li key={badge.id} className={owned ? 'is-earned' : undefined}>
                  <span className="m-badge-preview__icon"><Icon size={20} aria-hidden="true" /></span>
                  <strong>{badge.label}</strong>
                  <small>{owned ? 'Obtenu' : 'À débloquer'}</small>
                </li>
              )
            })}
          </ul>
        </section>

        <section className="m-card" aria-labelledby="dashboard-announcements-title">
          <div className="m-card__head">
            <div>
              <span className="m-eyebrow">Communications</span>
              <h2 id="dashboard-announcements-title">Annonces officielles</h2>
            </div>
            <a className="m-pill-link m-pill-link--dark" href="#communications">Tout voir <ArrowRight size={14} aria-hidden="true" /></a>
          </div>
          {ws && ws.announcements.length > 0 ? (
            <ul className="m-announcement-preview">
              {ws.announcements.slice(0, 2).map((announcement) => (
                <li key={announcement.id}>
                  <strong>{announcement.title}</strong>
                  <p>{announcement.body}</p>
                  <time dateTime={announcement.publishedAt}>{formatLongDate(announcement.publishedAt)}</time>
                </li>
              ))}
            </ul>
          ) : (
            <p className="m-empty">
              {workspace.kind === 'loading' ? 'Chargement des annonces…' : 'Aucune annonce publiée pour le moment.'}
            </p>
          )}
        </section>
      </div>

      <footer className="m-dash-foot">
        <span><ShieldCheck size={15} aria-hidden="true" /> Espace sécurisé · vos données restent privées</span>
        <span><Clock size={15} aria-hidden="true" /> Dernière connexion : session en cours</span>
        <span><TrendingUp size={15} aria-hidden="true" /> Aucun paiement automatique</span>
      </footer>
    </div>
  )
}
