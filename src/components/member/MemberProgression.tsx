import { Link } from '@tanstack/react-router'
import {
  ArrowRight,
  Award,
  CheckCircle2,
  Circle,
  Clock,
  FileText,
  GraduationCap,
  Layers,
  Lock,
  Wallet,
} from 'lucide-react'

import { WorkspaceAdministration } from '@/components/WorkspaceAdministration'
import { gradeLabels } from '@/data/badges'
import { participantJourney } from '@/data/program'
import {
  applicationStatusLabels,
  formatLongDate,
  type NetworkLoadable,
  type RunWorkspaceCommand,
  type WorkspaceLoadable,
} from '@/lib/member-format'
import type { Member } from '@/lib/member-schema'

const TOTAL_STAGES = 11

const tranches = [
  {
    n: 1,
    amount: '500 $',
    title: 'Inscription initiale',
    description: 'Création de l’espace compte, identification automatique, mot de passe, PIN et validation KYC.',
  },
  {
    n: 2,
    amount: '1 000 $',
    title: 'Projets',
    description: 'Enregistrement officiel de quatre projets dans l’écosystème.',
  },
  {
    n: 3,
    amount: '1 000 $',
    title: 'H-TRADE',
    description: 'Activation du compte professionnel H-TRADE.',
  },
]

const hierarchyLevels = [
  {
    n: 1,
    name: 'Ambassadeurs LIFEBANK',
    ranks: [
      'SAVER — Le Nouveau',
      'LBB.A — LifeBank Bronze Ambassador',
      'LBS.A — LifeBank Silver Ambassador',
      'LBG.A — LifeBank Gold Ambassador',
    ],
  },
  {
    n: 2,
    name: 'Administration LIFEBANK',
    ranks: [
      'LB.A1 — LifeBank Assistant',
      'LB.A2 — LifeBank Assistant Adjoint',
      'LB.S1 — LifeBank Secrétaire',
      'LB.S2 — LifeBank Secrétaire Adjoint',
    ],
  },
  {
    n: 3,
    name: 'Direction LIFEBANK',
    ranks: [
      'LB.D1 — LifeBank Directeur',
      'LB.D2 — LifeBank Directeur Adjoint',
      'LB.P1 — LifeBank Principal',
      'LB.P2 — LifeBank Principal Adjoint',
    ],
  },
  {
    n: 4,
    name: 'Division CDHF',
    ranks: [
      'COPRO-HI — Consciousness Programming',
      'AW+ — Architecture World+',
      'SCI-DI — Science Dimensionnelle',
      'IDR — Institut de Développement Révolutionnaire',
    ],
  },
  {
    n: 5,
    name: 'Fraternité',
    ranks: ['FRT 1 — Fraternité 1', 'FRT 2 — Fraternité 2', 'FRT 3 — Fraternité 3', 'FRT 4 — Fraternité 4'],
  },
  {
    n: 6,
    name: 'HUMANET TRADE',
    ranks: ['H-TRADE — Humanet Trade'],
  },
]

const generationScale = 'H1G · H2G = 10 H1G · H3G = 10 H2G · H4G = 10 H3G · H5G = 10 H4G · H6G = 10 H5G · H7G = 10 H6G · H8G = 10 H7G · H9G = 10 H8G'

export function ProgressionView({
  member,
  network,
  workspace,
  busy,
  message,
  error,
  run,
  onRetry,
}: {
  member: Member
  network: NetworkLoadable
  workspace: WorkspaceLoadable
  busy: boolean
  message: string
  error: string
  run: RunWorkspaceCommand
  onRetry: () => void
}) {
  const ws = workspace.kind === 'ready' ? workspace.data : null
  const grade = network.kind === 'ready' ? network.data.grade : null
  const status = member.application?.status ?? null
  const validated = ws?.stages ?? []
  const progress = Math.round((validated.length / TOTAL_STAGES) * 100)
  const nextStage = participantJourney
    .slice(0, TOTAL_STAGES)
    .map((stage, index) => ({ ...stage, number: index + 1 }))
    .find((stage) => !validated.includes(stage.number))

  return (
    <div className="m-page">
      <header className="m-page-head">
        <div>
          <span className="m-eyebrow">Programme de développement</span>
          <h1>PDHF &amp; Ma progression</h1>
          <p>Suivez votre admission, vos étapes validées et les conditions de votre parcours.</p>
        </div>
        {status === 'acceptee' && <span className="m-grade-pill">Admis au PDHF</span>}
      </header>

      {error && <div className="portal-alert" role="alert">{error}</div>}
      {message && <div className="portal-feedback" role="status">{message}</div>}

      <div className="m-stats">
        <div className="m-stat">
          <span className="m-stat__icon m-stat__icon--blue"><FileText size={19} aria-hidden="true" /></span>
          <div>
            <span>Statut d’admission</span>
            <strong>{status ? applicationStatusLabels[status] : 'Candidature à déposer'}</strong>
            <small>{member.application ? `Déposée le ${formatLongDate(member.application.submittedAt)}` : 'Depuis le tableau de bord'}</small>
          </div>
        </div>
        <div className="m-stat">
          <span className="m-stat__icon m-stat__icon--cyan"><GraduationCap size={19} aria-hidden="true" /></span>
          <div>
            <span>Grade actuel</span>
            <strong>{grade ? gradeLabels[grade] : '—'}</strong>
            <small>Attribué selon votre dossier</small>
          </div>
        </div>
        <div className="m-stat">
          <span className="m-stat__icon m-stat__icon--violet"><Layers size={19} aria-hidden="true" /></span>
          <div>
            <span>Étapes validées</span>
            <strong>{ws ? `${validated.length} / ${TOTAL_STAGES}` : '—'}</strong>
            <small>Validations enregistrées par les responsables</small>
          </div>
        </div>
        <div className="m-stat">
          <span className="m-stat__icon m-stat__icon--gold"><Award size={19} aria-hidden="true" /></span>
          <div>
            <span>Progression globale</span>
            <strong>{ws ? `${progress}%` : '—'}</strong>
            <small>{nextStage && ws ? `Prochaine étape : ${nextStage.title}` : ws ? 'Parcours complet' : 'Chargement…'}</small>
          </div>
        </div>
      </div>

      {workspace.kind === 'error' && (
        <div className="portal-alert" role="alert">
          {workspace.message} <button className="text-link" type="button" onClick={onRetry}>Réessayer</button>
        </div>
      )}

      <section className="m-card" aria-labelledby="progress-bar-title">
        <div className="m-card__head">
          <div>
            <span className="m-eyebrow">Avancement</span>
            <h2 id="progress-bar-title">Mon parcours PDHF</h2>
            <p>Les validations sont enregistrées par les responsables selon les critères du programme.</p>
          </div>
          <span className="m-progress-pill">{validated.length} / {TOTAL_STAGES} validées</span>
        </div>
        <div className="m-progress" aria-hidden="true"><span style={{ width: `${progress}%` }} /></div>
        {!member.application && (
          <p className="m-note">
            Déposez d’abord votre candidature depuis le <Link to="/espace-membre" className="m-inline-link">tableau de bord</Link>, puis attendez l’étude de la fondation.
          </p>
        )}
        <ol className="m-steps">
          {participantJourney.map((stage, index) => {
            const done = validated.includes(index + 1)
            const closed = index === TOTAL_STAGES
            return (
              <li key={stage.title} className={`m-step${done ? ' m-step--done' : ''}${closed ? ' m-step--closed' : ''}`}>
                <span className="m-step__number" aria-hidden="true">
                  {done ? <CheckCircle2 size={18} /> : closed ? <Lock size={16} /> : <Circle size={16} />}
                </span>
                <div>
                  <span className="m-step__phase">{stage.phase}</span>
                  <strong>{index + 1}. {stage.title}</strong>
                  <p>{stage.description}</p>
                  <small className="m-step__state">
                    {closed ? 'Service financier fermé' : done ? 'Validée' : 'À valider'}
                  </small>
                </div>
              </li>
            )
          })}
        </ol>
      </section>

      {ws && (
        <>
          <div className="m-grid m-grid--tranches">
            {tranches.map((tranche) => (
              <article className="m-card m-tranche" key={tranche.n}>
                <div className="m-tranche__head">
                  <span className="m-tranche__icon"><Wallet size={18} aria-hidden="true" /></span>
                  <div>
                    <span className="m-eyebrow">Tranche {tranche.n}</span>
                    <h2>{tranche.amount}</h2>
                    <strong>{tranche.title}</strong>
                  </div>
                </div>
                <p>{tranche.description}</p>
                <div className="m-tranche__status">
                  <span className="m-tag m-tag--muted"><Lock size={13} aria-hidden="true" /> Non suivie</span>
                  <small>Aucune validation financière n’est enregistrée dans l’espace membre. Le suivi des tranches n’est pas encore activé.</small>
                </div>
              </article>
            ))}
          </div>

          <section className="m-card" aria-labelledby="hierarchy-title">
            <details className="m-details">
              <summary>
                <span>
                  <span className="m-eyebrow">Référentiel</span>
                  <strong id="hierarchy-title">Les six niveaux hiérarchiques de l’écosystème</strong>
                </span>
                <ChevronRightIcon />
              </summary>
              <p className="m-note">
                Ce référentiel est présenté à titre informatif. Le niveau SAVE suit la chaîne de parrainage réelle :
                SAVER = nouveau participant inscrit, sans filleul direct ; LBB.A = au moins 1 filleul direct ;
                LBS.A = un filleul direct qui a lui-même parrainé au moins 1 personne ; LBG.A = une chaîne de
                3 filleuls directs. Les niveaux supérieurs restent attribués par les responsables.
              </p>
              <ol className="m-levels">
                {hierarchyLevels.map((level) => (
                  <li key={level.n}>
                    <span className="m-levels__number">Niveau {level.n}</span>
                    <strong>{level.name}</strong>
                    <ul>
                      {level.ranks.map((rank) => <li key={rank}>{rank}</li>)}
                    </ul>
                  </li>
                ))}
              </ol>
              <p className="m-note">
                Échelle générationnelle du réseau : {generationScale}.
              </p>
            </details>
          </section>

          <div className="m-grid m-grid--two">
            <section className="m-card" aria-labelledby="next-step-title">
              <div className="m-card__head">
                <div>
                  <span className="m-eyebrow">Prochaine étape</span>
                  <h2 id="next-step-title">{nextStage ? nextStage.title : 'Parcours complet'}</h2>
                  <p>{nextStage ? nextStage.description : 'Toutes les étapes sont validées. Le service financier reste fermé.'}</p>
                </div>
              </div>
              {nextStage && 'entity' in nextStage && nextStage.entity && (
                <p className="m-note">Entité liée : {nextStage.entity.toUpperCase()}. Consultez vos formations pour vos ressources autorisées.</p>
              )}
            </section>
            <section className="m-card" aria-labelledby="history-title">
              <div className="m-card__head">
                <div>
                  <span className="m-eyebrow">Historique</span>
                  <h2 id="history-title">Historique de progression</h2>
                </div>
              </div>
              <p className="m-empty">
                Les dates de validation et les changements de rang ne sont pas encore enregistrés dans l’espace membre.
                Seules les étapes validées sont affichées.
              </p>
            </section>
          </div>

          <WorkspaceAdministration workspace={ws} busy={busy} run={run} />
        </>
      )}

      {workspace.kind === 'loading' && (
        <div className="m-card m-state" role="status">Chargement de votre progression et des espaces autorisés…</div>
      )}
    </div>
  )
}

function ChevronRightIcon() {
  return <ArrowRight size={16} aria-hidden="true" />
}

export function TransactionsView() {
  return (
    <div className="m-page">
      <header className="m-page-head">
        <div>
          <span className="m-eyebrow">Finances</span>
          <h1>Mes transactions</h1>
          <p>Consultez les tranches du PDHF, les paiements et les commissions enregistrés à votre nom.</p>
        </div>
      </header>

      <div className="m-card m-info-banner">
        <span className="m-info-banner__icon"><Lock size={18} aria-hidden="true" /></span>
        <div>
          <strong>Le suivi financier n’est pas encore activé.</strong>
          <p>Aucun paiement, reçu ou commission n’est enregistré pour le moment. Aucune commission n’est calculée ni versée automatiquement.</p>
        </div>
      </div>

      <section className="m-card" aria-labelledby="tx-tranches-title">
        <div className="m-card__head">
          <div>
            <span className="m-eyebrow">Tranches PDHF</span>
            <h2 id="tx-tranches-title">Tranches de financement</h2>
            <p>Chaque tranche doit être validée par les responsables avant tout paiement.</p>
          </div>
        </div>
        <div className="m-grid m-grid--tranches">
          {tranches.map((tranche) => (
            <article className="m-tranche m-tranche--plain" key={tranche.n}>
              <div className="m-tranche__head">
                <span className="m-tranche__icon"><Wallet size={18} aria-hidden="true" /></span>
                <div>
                  <span className="m-eyebrow">Tranche {tranche.n}</span>
                  <h2>{tranche.amount}</h2>
                  <strong>{tranche.title}</strong>
                </div>
              </div>
              <p>{tranche.description}</p>
              <div className="m-tranche__status">
                <span className="m-tag m-tag--muted"><Clock size={13} aria-hidden="true" /> En attente de suivi</span>
                <small>Aucune date de validation enregistrée.</small>
              </div>
            </article>
          ))}
        </div>
      </section>

      <div className="m-grid m-grid--two">
        <section className="m-card" aria-labelledby="tx-payments-title">
          <div className="m-card__head">
            <div>
              <span className="m-eyebrow">Paiements</span>
              <h2 id="tx-payments-title">Historique des paiements et reçus</h2>
            </div>
          </div>
          <p className="m-empty">Aucun paiement ni reçu enregistré. Les reçus apparaîtront ici lorsqu’ils seront émis.</p>
        </section>
        <section className="m-card" aria-labelledby="tx-commissions-title">
          <div className="m-card__head">
            <div>
              <span className="m-eyebrow">Commissions</span>
              <h2 id="tx-commissions-title">Suivi des commissions</h2>
            </div>
          </div>
          <p className="m-empty">
            Aucune commission calculée, en attente, validée ou versée. Les règles de commission ne sont pas encore activées.
          </p>
        </section>
      </div>
    </div>
  )
}
