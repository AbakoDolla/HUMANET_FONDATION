import { useMemo, useState } from 'react'
import { Link } from '@tanstack/react-router'
import {
  ArrowRight,
  CheckCircle2,
  Crown,
  HelpCircle,
  Lock,
  Megaphone,
  Search,
  ShieldCheck,
} from 'lucide-react'

import { badgeCatalog, gradeLabels } from '@/data/badges'
import { accessLabels, buildEcosystem } from '@/data/member-ecosystem'
import {
  formatLongDate,
  gradeDescriptions,
  type NetworkLoadable,
  type WorkspaceLoadable,
} from '@/lib/member-format'

export function BadgesView({ network, workspace }: { network: NetworkLoadable; workspace: WorkspaceLoadable }) {
  if (network.kind === 'loading') {
    return <div className="m-page"><div className="m-card m-state" role="status">Chargement de vos badges et de votre grade…</div></div>
  }
  if (network.kind === 'error') {
    return (
      <div className="m-page">
        <div className="m-card m-state" role="alert">
          <h1>Badges indisponibles</h1>
          <p>{network.message}</p>
        </div>
      </div>
    )
  }

  const { grade, badges } = network.data
  const earned = new Set(badges)
  const ws = workspace.kind === 'ready' ? workspace.data : null
  const stageCount = ws?.stages.length ?? 0
  const accepted = grade !== 'candidat'
  const nextGrade = grade === 'candidat'
    ? { key: 'participant' as const, condition: 'Candidature acceptée par la fondation', current: accepted ? 1 : 0, target: 1, unit: 'candidature acceptée' }
    : grade === 'participant'
      ? { key: 'membre' as const, condition: '3 étapes du PDHF validées', current: Math.min(stageCount, 3), target: 3, unit: 'étapes validées' }
      : grade === 'membre'
        ? { key: 'ambassadeur' as const, condition: '8 étapes du PDHF validées', current: Math.min(stageCount, 8), target: 8, unit: 'étapes validées' }
        : null
  const nextPercent = nextGrade ? Math.round((nextGrade.current / nextGrade.target) * 100) : 100
  const badgePercent = Math.round((earned.size / badgeCatalog.length) * 100)

  return (
    <div className="m-page">
      <header className="m-page-head">
        <div>
          <span className="m-eyebrow">Distinctions</span>
          <h1>Mes badges &amp; grades</h1>
          <p>Votre grade et vos badges sont attribués automatiquement selon vos données réelles.</p>
        </div>
      </header>

      <div className="m-grid m-grid--two">
        <section className="m-card m-card--dark m-grade-card" aria-labelledby="grade-title">
          <div className="m-grade-card__top">
            <span className="m-grade-card__icon"><Crown size={26} aria-hidden="true" /></span>
            <div>
              <span className="m-eyebrow m-eyebrow--light">Grade actuel</span>
              <h2 id="grade-title">{gradeLabels[grade]}</h2>
              <p>Code · {grade.toUpperCase()}</p>
            </div>
          </div>
          <p className="m-grade-card__desc">{gradeDescriptions[grade]}</p>
          {nextGrade ? (
            <div className="m-grade-next">
              <div className="m-grade-next__head">
                <span>Prochain grade · {gradeLabels[nextGrade.key]}</span>
                <strong>{nextPercent}%</strong>
              </div>
              <div className="m-progress m-progress--dark" aria-hidden="true"><span style={{ width: `${nextPercent}%` }} /></div>
              <p>Condition : {nextGrade.condition} ({nextGrade.current} / {nextGrade.target} {nextGrade.unit}).</p>
            </div>
          ) : (
            <p className="m-grade-card__desc">Vous avez atteint le grade le plus élevé de l’espace membre.</p>
          )}
          <p className="m-dark-muted m-small">Les dates d’obtention des grades et badges ne sont pas encore enregistrées.</p>
        </section>

        <section className="m-card" aria-labelledby="grade-rules-title">
          <div className="m-card__head">
            <div>
              <span className="m-eyebrow">Règles</span>
              <h2 id="grade-rules-title">Comment évoluent les grades</h2>
              <p>Les grades dépendent de la candidature et des étapes validées par les responsables.</p>
            </div>
            <span className="m-progress-pill">{earned.size} / {badgeCatalog.length} badges</span>
          </div>
          <div className="m-progress" aria-hidden="true"><span style={{ width: `${badgePercent}%` }} /></div>
          <ul className="m-grade-rules">
            <li><span>Candidat</span><small>Candidature non acceptée ou non déposée.</small></li>
            <li><span>Participant PDHF</span><small>Candidature acceptée.</small></li>
            <li><span>Membre</span><small>Candidature acceptée et 3 étapes validées.</small></li>
            <li><span>Ambassadeur</span><small>Candidature acceptée et 8 étapes validées.</small></li>
          </ul>
        </section>
      </div>

      <section className="m-card" aria-labelledby="badges-grid-title">
        <div className="m-card__head">
          <div>
            <span className="m-eyebrow">Badges</span>
            <h2 id="badges-grid-title">Mes badges</h2>
            <p>Les badges récompensent votre parcours et vos accès. Ils sont attribués automatiquement selon vos données.</p>
          </div>
        </div>
        <ul className="badge-grid">
          {badgeCatalog.map((badge) => {
            const Icon = badge.icon
            const owned = earned.has(badge.id)
            return (
              <li key={badge.id} className={owned ? 'badge badge--earned' : 'badge'}>
                <span className="badge__icon">{owned ? <Icon size={20} aria-hidden="true" /> : <Lock size={17} aria-hidden="true" />}</span>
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
    </div>
  )
}

export function EcosystemView({ workspace }: { workspace: WorkspaceLoadable }) {
  const ws = workspace.kind === 'ready' ? workspace.data : null
  const entries = buildEcosystem(ws)

  return (
    <div className="m-page">
      <header className="m-page-head">
        <div>
          <span className="m-eyebrow">Écosystème HUMANET</span>
          <h1>Portails de l’écosystème</h1>
          <p>Consultez les entités de la fondation et le statut réel de votre accès.</p>
        </div>
      </header>

      {workspace.kind === 'loading' && <div className="m-card m-state" role="status">Vérification de vos accès…</div>}
      {workspace.kind === 'error' && <div className="portal-alert" role="alert">{workspace.message}</div>}

      <div className="m-eco-cards">
        {entries.map((entry) => (
          <article key={entry.slug} className={`m-eco-card m-eco-card--${entry.access}`}>
            <header className="m-eco-card__head">
              <span className="m-eco-card__logo">
                {entry.logo ? <img src={entry.logo} alt="" loading="lazy" /> : <span aria-hidden="true">{entry.name.slice(0, 2)}</span>}
              </span>
              <div>
                <h2>{entry.name}</h2>
                <small>{entry.fullName}</small>
              </div>
              <span className={`m-access m-access--${entry.access}`}>
                {entry.access === 'open' ? <CheckCircle2 size={13} aria-hidden="true" /> : <Lock size={12} aria-hidden="true" />}
                {accessLabels[entry.access]}
              </span>
            </header>
            <p>{entry.description}</p>
            <dl className="m-eco-card__meta">
              <div><dt>Mission</dt><dd>{entry.mission}</dd></div>
              <div><dt>Statut du membre</dt><dd>{entry.statusNote}</dd></div>
            </dl>
            {entry.portalSlug ? (
              <a className="button button--primary" href={`#portail/${entry.portalSlug}`}>Ouvrir le portail <ArrowRight size={15} aria-hidden="true" /></a>
            ) : (
              <span className="button button--light m-button--disabled" aria-disabled="true">
                {entry.access === 'restricted' ? 'Accès non autorisé' : 'Bientôt disponible'}
              </span>
            )}
          </article>
        ))}
      </div>
    </div>
  )
}

export function CommunicationsView({ workspace }: { workspace: WorkspaceLoadable }) {
  const [query, setQuery] = useState('')
  const ws = workspace.kind === 'ready' ? workspace.data : null
  const announcements = useMemo(() => {
    const list = ws?.announcements ?? []
    const needle = query.trim().toLowerCase()
    return needle
      ? list.filter((item) => `${item.title} ${item.body}`.toLowerCase().includes(needle))
      : list
  }, [ws, query])

  return (
    <div className="m-page">
      <header className="m-page-head">
        <div>
          <span className="m-eyebrow">Communications</span>
          <h1>Annonces officielles</h1>
          <p>Retrouvez les communications publiées par les responsables de la fondation.</p>
        </div>
      </header>

      {workspace.kind === 'loading' && <div className="m-card m-state" role="status">Chargement des annonces…</div>}
      {workspace.kind === 'error' && <div className="portal-alert" role="alert">{workspace.message}</div>}

      <div className="m-card m-info-banner">
        <span className="m-info-banner__icon"><Megaphone size={18} aria-hidden="true" /></span>
        <div>
          <strong>Messagerie interne non disponible.</strong>
          <p>Les messages privés et les notifications automatiques ne sont pas encore activés. Seules les annonces officielles sont affichées.</p>
        </div>
      </div>

      {ws && (
        <section className="m-card" aria-labelledby="announcements-title">
          <div className="m-card__head">
            <div>
              <span className="m-eyebrow">Boîte de réception</span>
              <h2 id="announcements-title">Annonces ({ws.announcements.length})</h2>
            </div>
          </div>
          <label className="network-search">
            <Search size={16} aria-hidden="true" />
            <span className="sr-only">Rechercher une annonce</span>
            <input type="search" placeholder="Rechercher une annonce" value={query} onChange={(event) => setQuery(event.target.value)} />
          </label>
          {announcements.length === 0 ? (
            <p className="m-empty">{ws.announcements.length === 0 ? 'Aucune annonce publiée pour le moment.' : 'Aucune annonce ne correspond à votre recherche.'}</p>
          ) : (
            <ul className="m-announcements">
              {announcements.map((announcement) => (
                <li key={announcement.id}>
                  <div className="m-announcements__head">
                    <h3>{announcement.title}</h3>
                    <time dateTime={announcement.publishedAt}>{formatLongDate(announcement.publishedAt)}</time>
                  </div>
                  <p className="workspace-text">{announcement.body}</p>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  )
}

const faq = [
  {
    question: 'Comment confirmer mon adresse électronique ?',
    answer: 'Ouvrez le lien reçu par e-mail après l’inscription. Si le lien a expiré, demandez un nouveau message depuis la page de connexion.',
  },
  {
    question: 'J’ai oublié mon mot de passe, que faire ?',
    answer: 'Depuis la page de connexion, utilisez « Mot de passe oublié ? ». Vous pouvez aussi demander un lien de réinitialisation depuis Paramètres, ou définir un nouveau mot de passe directement si vous êtes connecté.',
  },
  {
    question: 'Comment inviter un membre dans mon réseau ?',
    answer: 'Copiez ou partagez votre lien d’invitation depuis « Mon réseau ». Le réseau compte les inscriptions sur neuf générations. Aucune commission ni paiement n’est calculé automatiquement.',
  },
  {
    question: 'Pourquoi certains portails sont-ils verrouillés ?',
    answer: 'Les accès SAVE, SCI-DI et COPRO-HI sont attribués par un responsable. Les autres portails de l’écosystème sont en préparation et ne sont pas encore opérationnels.',
  },
  {
    question: 'Pourquoi ma candidature est-elle toujours en attente ?',
    answer: 'La fondation étudie chaque dossier. Le dépôt d’une candidature ne vaut pas admission. Le statut se met à jour dans « PDHF & Ma progression ».',
  },
  {
    question: 'Comment mes données personnelles sont-elles utilisées ?',
    answer: 'Consultez la politique de confidentialité accessible depuis le pied de page de l’espace membre. Seules les informations nécessaires au suivi du dossier sont affichées.',
  },
]

export function AssistanceView() {
  return (
    <div className="m-page">
      <header className="m-page-head">
        <div>
          <span className="m-eyebrow">Aide</span>
          <h1>Assistance</h1>
          <p>Consultez les réponses aux questions fréquentes sur votre espace membre.</p>
        </div>
      </header>

      <div className="m-card m-info-banner">
        <span className="m-info-banner__icon"><HelpCircle size={18} aria-hidden="true" /></span>
        <div>
          <strong>Centre de tickets non disponible.</strong>
          <p>Le formulaire de demande d’assistance et l’historique des demandes ne sont pas encore activés. Aucune demande ne peut être envoyée depuis cet espace pour le moment.</p>
        </div>
      </div>

      <section className="m-card" aria-labelledby="faq-title">
        <div className="m-card__head">
          <div>
            <span className="m-eyebrow">FAQ</span>
            <h2 id="faq-title">Questions fréquentes</h2>
          </div>
        </div>
        <div className="m-faq">
          {faq.map((item) => (
            <details key={item.question}>
              <summary>{item.question}</summary>
              <p>{item.answer}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="m-card" aria-labelledby="assistance-legal-title">
        <div className="m-card__head">
          <div>
            <span className="m-eyebrow">Documents</span>
            <h2 id="assistance-legal-title">Guides et documents utiles</h2>
          </div>
        </div>
        <div className="m-link-row">
          <Link className="button button--light" to="/conditions-utilisation">Conditions d’utilisation</Link>
          <Link className="button button--light" to="/politique-confidentialite">Politique de confidentialité</Link>
          <a className="button button--light" href="#assistance">Retour en haut</a>
        </div>
        <p className="m-note"><ShieldCheck size={15} aria-hidden="true" /> Ne partagez jamais votre mot de passe. HUMANET ne le demande jamais par message.</p>
      </section>
    </div>
  )
}
