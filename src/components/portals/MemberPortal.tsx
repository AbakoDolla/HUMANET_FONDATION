import { useEffect, useMemo, useState, type ReactNode } from 'react'
import {
  Activity,
  ArrowRight,
  Award,
  BookOpen,
  Briefcase,
  Building2,
  CheckCircle2,
  FileText,
  FolderKanban,
  Globe2,
  GraduationCap,
  Hammer,
  Landmark,
  Layers,
  Library,
  LineChart,
  MessageSquare,
  Network,
  PenLine,
  Route,
  Scale,
  ShieldCheck,
  Sparkles,
  UserRound,
  type LucideIcon,
} from 'lucide-react'

import { MemberGenealogy } from '@/components/MemberGenealogy'
import { MemberNetwork } from '@/components/MemberNetwork'
import { LearningWorkspace } from '@/components/LearningWorkspace'
import { MarkdownView } from '@/components/lms/MarkdownView'
import { MemberKycView } from '@/components/member/MemberKyc'
import { MemberLms } from '@/components/member/MemberLms'
import { ProfileView, SettingsView } from '@/components/member/MemberProfile'
import { AssistanceView, BadgesView } from '@/components/member/MemberExtras'
import { ProjectsView } from '@/components/member/MemberWorkspace'
import {
  PortalAccessDenied,
  PortalCommunications,
  PortalDocumentsEmpty,
  PortalEmpty,
  PortalNotice,
  PortalPageHead,
  PortalStat,
} from '@/components/portals/PortalKit'
import { HtradeChartsPanel } from '@/components/portals/HtradeCharts'
import {
  MarketInstrumentsPanel,
  MarketTerminalPanel,
  MarketWatchlistPanel,
} from '@/components/portals/MarketTerminal'
import { MindCoinPanel } from '@/components/portals/MindCoinPanel'
import { PdhfPlanPanel } from '@/components/portals/PdhfPlanPanel'
import { TraderTable } from '@/components/portals/TraderTable'
import {
  PortalEntriesPanel,
  entriesForPortal,
  usePortalEntries,
  type PortalEntryTypeOption,
} from '@/components/portals/PortalEntries'
import { gradeLabels } from '@/data/badges'
import { getPortal, type PortalConfig, type PortalSlug } from '@/data/portals'
import {
  applicationStatusLabels,
  formatLongDate,
  initials,
  type Loadable,
  type NetworkLoadable,
  type RunWorkspaceCommand,
  type WorkspaceLoadable,
} from '@/lib/member-format'
import type { Member } from '@/lib/member-schema'
import type { LmsMemberSnapshot } from '@/lib/lms-schema'
import { kycStatusLabels } from '@/lib/kyc-schema'
import { getKyc, getLmsMember, PortalError } from '@/lib/portal-api'

type EntryPortal = 'idr' | 'frt' | 'aw-plus'

const entryTypes: Record<EntryPortal, PortalEntryTypeOption[]> = {
  idr: [
    { value: 'essai', label: 'Essai' },
    { value: 'manifeste', label: 'Manifeste' },
    { value: 'charte', label: 'Charte éthique' },
    { value: 'texte-fondateur', label: 'Texte fondateur' },
    { value: 'autre', label: 'Autre texte' },
  ],
  frt: [
    { value: 'mediation', label: 'Demande de médiation' },
    { value: 'ethique', label: 'Question d’éthique' },
    { value: 'solidarite', label: 'Demande de solidarité' },
    { value: 'autre', label: 'Autre dossier' },
  ],
  'aw-plus': [
    { value: 'projet-habitat', label: 'Projet habitat' },
    { value: 'urbanisme', label: 'Urbanisme' },
    { value: 'infrastructure', label: 'Infrastructure' },
    { value: 'autre', label: 'Autre demande' },
  ],
}

function useLms(enabled: boolean): Loadable<LmsMemberSnapshot> {
  const [state, setState] = useState<Loadable<LmsMemberSnapshot>>({ kind: 'loading' })
  useEffect(() => {
    if (!enabled) {
      setState({ kind: 'ready', data: { generatedAt: '', courses: [] } })
      return
    }
    let active = true
    getLmsMember()
      .then((data) => { if (active) setState({ kind: 'ready', data }) })
      .catch((failure: unknown) => {
        if (active) {
          setState({
            kind: 'error',
            message: failure instanceof PortalError ? failure.message : 'Vos formations sont momentanément indisponibles.',
          })
        }
      })
    return () => { active = false }
  }, [enabled])
  return state
}

function PortalShortcuts({ portal, ids }: { portal: PortalConfig; ids: string[] }) {
  const items = ids
    .map((id) => portal.sections.find((section) => section.id === id))
    .filter((item): item is PortalConfig['sections'][number] => Boolean(item))
  return (
    <div className="portal-shortcuts">
      {items.map((item) => {
        const Icon = item.icon
        return (
          <a key={item.id} className="portal-shortcut" href={`#portail/${portal.slug}/${item.id}`}>
            <span className="portal-shortcut__icon"><Icon size={18} aria-hidden="true" /></span>
            <span>
              <strong>{item.label}</strong>
              <small>{item.description}</small>
            </span>
            <ArrowRight size={15} aria-hidden="true" />
          </a>
        )
      })}
    </div>
  )
}

function PortalActivity({ workspace, limit = 5 }: { workspace: WorkspaceLoadable; limit?: number }) {
  const announcements = workspace.kind === 'ready' ? workspace.data.announcements : []
  if (announcements.length === 0) {
    return <p className="portal-muted">Aucune activité officielle récente.</p>
  }
  return (
    <ul className="portal-feed">
      {announcements.slice(0, limit).map((announcement) => (
        <li key={announcement.id}>
          <div>
            <strong>{announcement.title}</strong>
            <time dateTime={announcement.publishedAt}>{formatLongDate(announcement.publishedAt)}</time>
          </div>
          <p>{announcement.body}</p>
        </li>
      ))}
    </ul>
  )
}

function PortalNetworkSummary({ network, portal }: { network: NetworkLoadable; portal: PortalConfig }) {
  if (network.kind === 'loading') return <div className="portal-loading" role="status">Chargement de votre réseau…</div>
  if (network.kind === 'error') return <div className="portal-alert" role="alert">{network.message}</div>
  const data = network.data
  return (
    <>
      <div className="portal-stats">
        <PortalStat icon={Network} label="Réseau total" value={data.total} note="Inscriptions sur neuf générations" />
        <PortalStat icon={UserRound} label="Filleuls directs" value={data.generations[0]?.count ?? 0} note="Première génération" />
        <PortalStat icon={Award} label="Grade actuel" value={gradeLabels[data.grade]} note="Attribué par la fondation" />
        <PortalStat icon={Route} label="Code de parrainage" value={data.referralCode ? 'Actif' : 'Aucun'} note="Partagez votre lien d’invitation" />
      </div>
      <div className="portal-link-row">
        <a className="portal-btn" href="#reseau">Voir mon réseau complet <ArrowRight size={14} aria-hidden="true" /></a>
      </div>
      <PortalNotice tone="pending" title="Critères de progression à confirmer">
        <p>
          Les critères de passage de {portal.name} ne sont pas encore configurés par un administrateur. Aucun grade
          n’est attribué automatiquement à partir du nombre de filleuls.
        </p>
      </PortalNotice>
    </>
  )
}

function KycView({ member, portal }: { member: Member; portal: PortalConfig }) {
  return <MemberKycView member={member} portal={portal} />
}

function PendingFeature({
  portal,
  label,
  title,
  description,
  bullets,
}: {
  portal: PortalConfig
  label: string
  title: string
  description: string
  bullets: string[]
}) {
  return (
    <>
      <PortalPageHead portal={portal} label={label} title={title} description={description} />
      <PortalNotice tone="pending" title="Fonction non activée">
        <p>Cette rubrique n’est pas encore reliée à un service réel. Aucune donnée n’est simulée.</p>
      </PortalNotice>
      <section className="portal-panel">
        <div className="portal-panel__head">
          <div>
            <span className="portal-eyebrow">Prévu lorsque le service sera validé</span>
            <h2>Contenu de la rubrique</h2>
          </div>
        </div>
        <ul className="portal-bullets">
          {bullets.map((bullet) => <li key={bullet}>{bullet}</li>)}
        </ul>
      </section>
    </>
  )
}

/* ---------- LifeBank ---------- */

function LifeBankDashboard({
  portal,
  member,
  network,
  workspace,
}: {
  portal: PortalConfig
  member: Member
  network: NetworkLoadable
  workspace: WorkspaceLoadable
}) {
  const profile = member.profile
  const net = network.kind === 'ready' ? network.data : null
  const ws = workspace.kind === 'ready' ? workspace.data : null
  const status = member.application?.status ?? null
  const [kycLabel, setKycLabel] = useState('Pièces non déposées')
  useEffect(() => {
    let active = true
    getKyc()
      .then((data) => { if (active) setKycLabel(kycStatusLabels[data.status]) })
      .catch(() => undefined)
    return () => { active = false }
  }, [])
  return (
    <>
      <PortalPageHead
        portal={portal}
        label="Tableau de bord"
        title={`Bonjour ${profile.firstName}`}
        description="Votre espace d’affiliation, de suivi du réseau et de votre compte HUMANET."
      />
      <section className="portal-hero portal-hero--lifebank">
        <div className="portal-hero__id">
          <span className="portal-hero__avatar" aria-hidden="true">
            {profile.photoUrl ? <img src={profile.photoUrl} alt="" /> : initials(profile.firstName, profile.lastName)}
          </span>
          <div>
            <span className="portal-eyebrow">Carte de membre HUMANET</span>
            <h2>{profile.firstName} {profile.lastName}</h2>
            <p>Matricule #{profile.humanetId}</p>
          </div>
          <span className="portal-pill">{status ? applicationStatusLabels[status] : 'Candidat'}</span>
        </div>
        <div className="portal-hero__meta">
          <div><span>Grade validé</span><strong>{net ? gradeLabels[net.grade] : '—'}</strong></div>
          <div><span>Statut KYC</span><strong>{kycLabel}</strong></div>
          <div><span>Adresse électronique</span><strong>{member.email}</strong></div>
        </div>
      </section>

      <div className="portal-stats">
        <PortalStat icon={Network} label="Réseau total" value={net?.total ?? '—'} note="Neuf générations" />
        <PortalStat icon={UserRound} label="Filleuls directs" value={net?.generations[0]?.count ?? '—'} note="Première génération" />
        <PortalStat icon={Award} label="Grade" value={net ? gradeLabels[net.grade] : '—'} note="Selon votre dossier réel" />
        <PortalStat icon={Route} label="Étapes PDHF" value={ws ? ws.stages.length : '—'} note="Étapes validées par les responsables" />
      </div>

      <div className="portal-columns">
        <section className="portal-panel">
          <div className="portal-panel__head">
            <div>
              <span className="portal-eyebrow">Raccourcis</span>
              <h2>Actions autorisées</h2>
            </div>
          </div>
          <PortalShortcuts portal={portal} ids={['identite', 'kyc', 'reseau', 'genealogie', 'grades', 'notifications']} />
        </section>
        <section className="portal-panel">
          <div className="portal-panel__head">
            <div>
              <span className="portal-eyebrow">Activité</span>
              <h2>Activité récente</h2>
            </div>
          </div>
          <PortalActivity workspace={workspace} />
        </section>
      </div>

      <PortalNotice tone="warning" title="Aucun paiement en ligne connecté">
        <p>
          Les gains MindCoin (iC) enregistrés apparaissent dans la section « MindCoin / iC ». Aucun service de
          paiement en ligne n’est connecté : seules les opérations LIFEBANK confirmées et enregistrées par
          l’administration alimentent votre solde. Aucune progression vers un niveau supérieur n’est inventée.
        </p>
      </PortalNotice>
    </>
  )
}

/* ---------- COPRO-HI ---------- */

function CoproDashboard({
  portal,
  workspace,
  lms,
  allowed,
}: {
  portal: PortalConfig
  workspace: WorkspaceLoadable
  lms: Loadable<LmsMemberSnapshot>
  allowed: boolean
}) {
  if (!allowed) {
    return (
      <>
        <PortalPageHead portal={portal} label="Dashboard" title={portal.name} description={portal.mission} />
        <PortalAccessDenied portal={portal} />
      </>
    )
  }
  const ws = workspace.kind === 'ready' ? workspace.data : null
  const courses = lms.kind === 'ready' ? lms.data.courses : []
  const projects = ws?.projects ?? []
  const openTasks = projects.flatMap((project) => project.tasks).filter((task) => !task.completed).length
  return (
    <>
      <PortalPageHead
        portal={portal}
        label="Dashboard"
        title="Espace Consciousness Programming"
        description="Programmes de réflexion, développement du potentiel humain et suivi de vos projets."
      />
      <section className="portal-hero portal-hero--copro">
        <div>
          <span className="portal-eyebrow">Shape Your Reality</span>
          <h2>Votre espace de programmation consciente</h2>
          <p>Reality Studio, quatre projets et analyse de progression objective.</p>
        </div>
        <div className="portal-hero__badge"><img src={portal.logo} alt={`Logo ${portal.name}`} /></div>
      </section>
      <div className="portal-stats">
        <PortalStat icon={BookOpen} label="Programmes accessibles" value={courses.length} note="Catalogue de formation" />
        <PortalStat icon={FolderKanban} label="Projets enregistrés" value={projects.length} note="Vos dossiers" />
        <PortalStat icon={Activity} label="Tâches ouvertes" value={openTasks} note="Plans de travail" />
        <PortalStat icon={Layers} label="Étapes PDHF" value={ws?.stages.length ?? 0} note="Étapes validées" />
      </div>
      <PortalShortcuts portal={portal} ids={['reality-studio', 'projets', 'progression', 'ressources']} />
    </>
  )
}

function CoproProgression({
  portal,
  workspace,
  lms,
}: {
  portal: PortalConfig
  workspace: WorkspaceLoadable
  lms: Loadable<LmsMemberSnapshot>
}) {
  const ws = workspace.kind === 'ready' ? workspace.data : null
  const courses = lms.kind === 'ready' ? lms.data.courses : []
  const modulesDone = courses.reduce((total, course) => total + course.completedModules, 0)
  const lessonsDone = courses.reduce((total, course) => total + course.completedLessons, 0)
  const projects = ws?.projects ?? []
  const tasks = projects.flatMap((project) => project.tasks)
  const doneTasks = tasks.filter((task) => task.completed).length
  const recent = [...projects].sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()).slice(0, 5)
  return (
    <>
      <PortalPageHead
        portal={portal}
        label="Analyse de progression"
        title="Progression objective"
        description="Métriques calculées uniquement à partir de vos données réelles. Aucun score cognitif ni mesure médicale."
      />
      <div className="portal-stats">
        <PortalStat icon={Layers} label="Modules terminés" value={modulesDone} note="Formations confondues" />
        <PortalStat icon={CheckCircle2} label="Leçons terminées" value={lessonsDone} note="Progression enregistrée" />
        <PortalStat icon={FolderKanban} label="Projets enregistrés" value={projects.length} note="Dossiers créés" />
        <PortalStat icon={Activity} label="Tâches terminées" value={`${doneTasks} / ${tasks.length}`} note="Plans de travail" />
      </div>
      <section className="portal-panel">
        <div className="portal-panel__head">
          <div>
            <span className="portal-eyebrow">Activité</span>
            <h2>Projets récemment mis à jour</h2>
          </div>
        </div>
        {recent.length === 0 ? (
          <PortalEmpty icon={FolderKanban} title="Aucun projet enregistré">
            <p>Créez un projet dans « Mes quatre projets » pour alimenter cette analyse.</p>
          </PortalEmpty>
        ) : (
          <ul className="portal-feed">
            {recent.map((project) => (
              <li key={project.id}>
                <div>
                  <strong>{project.title}</strong>
                  <time dateTime={project.updatedAt}>{formatLongDate(project.updatedAt)}</time>
                </div>
                <p>{project.tasks.length === 0 ? 'Sans plan de travail.' : `${project.tasks.filter((task) => task.completed).length} / ${project.tasks.length} tâches terminées.`}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  )
}

/* ---------- AW+ ---------- */

function AwDashboard({
  portal,
  workspace,
  entries,
}: {
  portal: PortalConfig
  workspace: WorkspaceLoadable
  entries: ReturnType<typeof usePortalEntries>
}) {
  const list = entriesForPortal(entries, 'aw-plus')
  const drafts = list.filter((entry) => entry.status === 'brouillon').length
  const submitted = list.filter((entry) => entry.status !== 'brouillon').length
  const ws = workspace.kind === 'ready' ? workspace.data : null
  return (
    <>
      <PortalPageHead
        portal={portal}
        label="Dashboard"
        title="Studio d’architecture numérique AW+"
        description="Architecture, habitat, urbanisme et développement territorial durable."
      />
      <section className="portal-hero portal-hero--aw">
        <div>
          <span className="portal-eyebrow">Architecture World +</span>
          <h2>De l’idée au bâtiment</h2>
          <p>Catalogue habitat, demandes de conception, urbanisme et suivi des chantiers.</p>
        </div>
        <div className="portal-hero__badge"><img src={portal.logo} alt={`Logo ${portal.name}`} /></div>
      </section>
      <div className="portal-stats">
        <PortalStat icon={Building2} label="Projets publiés" value={0} note="Catalogue habitat à alimenter" />
        <PortalStat icon={PenLine} label="Mes demandes" value={list.length} note={`${drafts} brouillon(s), ${submitted} soumise(s)`} />
        <PortalStat icon={Hammer} label="Chantiers actifs" value={0} note="Aucun chantier enregistré" />
        <PortalStat icon={Route} label="Étapes PDHF" value={ws?.stages.length ?? 0} note="Étapes validées" />
      </div>
      <PortalShortcuts portal={portal} ids={['catalogue', 'projets', 'urbanisme', 'chantiers', 'notifications']} />
      <PortalNotice tone="pending" title="Catalogue et chantiers gérés par AW+">
        <p>
          Le catalogue des projets habitat, les plans, les modélisations 3D et le suivi des chantiers seront publiés
          par les responsables AW+. Aucun projet fictif n’est présenté comme une réalisation réelle.
        </p>
      </PortalNotice>
    </>
  )
}

/* ---------- SCI-DI ---------- */

function SciDiDashboard({
  portal,
  workspace,
  lms,
  allowed,
}: {
  portal: PortalConfig
  workspace: WorkspaceLoadable
  lms: Loadable<LmsMemberSnapshot>
  allowed: boolean
}) {
  if (!allowed) {
    return (
      <>
        <PortalPageHead portal={portal} label="Dashboard" title={portal.name} description={portal.mission} />
        <PortalAccessDenied portal={portal} />
      </>
    )
  }
  const ws = workspace.kind === 'ready' ? workspace.data : null
  const courses = lms.kind === 'ready' ? lms.data.courses : []
  const resources = ws ? ws.resources.filter((resource) => resource.portal === 'sci-di') : []
  const certificates = courses.filter((course) => course.certificate).length
  return (
    <>
      <PortalPageHead
        portal={portal}
        label="Dashboard"
        title="Laboratoire de recherche SCI-DI"
        description="Recherche scientifique, documentation et formation en sciences dimensionnelles."
      />
      <section className="portal-hero portal-hero--scidi">
        <div>
          <span className="portal-eyebrow">Science Dimensionnelle</span>
          <h2>Laboratoire numérique</h2>
          <p>Cours, publications, base documentaire et validation scientifique.</p>
        </div>
        <div className="portal-hero__badge"><img src={portal.logo} alt={`Logo ${portal.name}`} /></div>
      </section>
      <div className="portal-stats">
        <PortalStat icon={BookOpen} label="Travaux accessibles" value={courses.length} note="Catalogue SCI-DI" />
        <PortalStat icon={Library} label="Publications" value={resources.length} note="Ressources publiées" />
        <PortalStat icon={Award} label="Certificats" value={certificates} note="Obtenus après quiz" />
        <PortalStat icon={Route} label="Étapes PDHF" value={ws?.stages.length ?? 0} note="Étapes validées" />
      </div>
      <PortalShortcuts portal={portal} ids={['laboratoire', 'publications', 'donnees', 'validation', 'notifications']} />
    </>
  )
}

function SciDiLaboratoire({
  portal,
  member,
  workspace,
}: {
  portal: PortalConfig
  member: Member
  workspace: WorkspaceLoadable
}) {
  const ws = workspace.kind === 'ready' ? workspace.data : null
  return (
    <>
      <PortalPageHead
        portal={portal}
        label="Laboratoire de recherche"
        title="Laboratoire de recherche"
        description="Cours, ressources pédagogiques et exercices d’application."
      />
      <MemberLms member={member} />
      {ws && (
        <LearningWorkspace
          portal="sci-di"
          canLearn={ws.access.includes('sci-di')}
          canManage={ws.permissions.includes('programme')}
        />
      )}
      <PortalNotice tone="info" title="Simulation et calcul scientifique">
        <p>
          Le centre de simulation et de calcul n’est pas encore disponible : aucun moteur de calcul n’est connecté et
          aucun résultat scientifique n’est simulé.
        </p>
      </PortalNotice>
    </>
  )
}

function ResourcesPanel({ portal, workspace, onlyPortal }: { portal: PortalConfig; workspace: WorkspaceLoadable; onlyPortal?: 'save' | 'sci-di' }) {
  const resources = workspace.kind === 'ready'
    ? workspace.data.resources.filter((resource) => !onlyPortal || resource.portal === onlyPortal)
    : []
  return (
    <>
      {workspace.kind === 'loading' && <div className="portal-loading" role="status">Chargement des publications…</div>}
      {workspace.kind === 'error' && <div className="portal-alert" role="alert">{workspace.message}</div>}
      <section className="portal-panel">
        <div className="portal-panel__head">
          <div>
            <span className="portal-eyebrow">Publications</span>
            <h2>Publications et revues ({resources.length})</h2>
          </div>
          <Library size={18} aria-hidden="true" />
        </div>
        {resources.length === 0 ? (
          <PortalEmpty icon={Library} title="Aucune publication">
            <p>Les publications scientifiques et revues de {portal.name} seront affichées ici lorsqu’elles seront publiées.</p>
          </PortalEmpty>
        ) : (
          <ul className="portal-feed">
            {resources.map((resource) => (
              <li key={resource.id}>
                <div>
                  <strong>{resource.title}</strong>
                  <time dateTime={resource.publishedAt}>{formatLongDate(resource.publishedAt)}</time>
                </div>
                <div className="portal-markdown"><MarkdownView content={resource.body} images={[]} /></div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  )
}

function ValidationView({
  portal,
  member,
  network,
  workspace,
}: {
  portal: PortalConfig
  member: Member
  network: NetworkLoadable
  workspace: WorkspaceLoadable
}) {
  const net = network.kind === 'ready' ? network.data : null
  const ws = workspace.kind === 'ready' ? workspace.data : null
  return (
    <>
      <PortalPageHead portal={portal} label="Validation réseau" title="Validation réseau" description="Critères documentés et état réel de votre dossier." />
      <div className="portal-stats">
        <PortalStat icon={ShieldCheck} label="Statut de candidature" value={member.application ? applicationStatusLabels[member.application.status] : 'Non déposée'} note="Dossier PDHF" />
        <PortalStat icon={Award} label="Grade actuel" value={net ? gradeLabels[net.grade] : '—'} note="Attribué par la fondation" />
        <PortalStat icon={Route} label="Étapes validées" value={ws?.stages.length ?? 0} note="Sur onze étapes PDHF" />
      </div>
      <PortalNotice tone="pending" title="Critères de validation non configurés">
        <p>
          Les critères de validation réseau et les pièces justificatives demandées ne sont pas encore publiés.
          Aucun critère n’est coché ou validé automatiquement.
        </p>
      </PortalNotice>
    </>
  )
}

/* ---------- IDR ---------- */

function IdrDashboard({
  portal,
  entries,
  lms,
  network,
}: {
  portal: PortalConfig
  entries: ReturnType<typeof usePortalEntries>
  lms: Loadable<LmsMemberSnapshot>
  network: NetworkLoadable
}) {
  const list = entriesForPortal(entries, 'idr')
  const courses = lms.kind === 'ready' ? lms.data.courses : []
  const net = network.kind === 'ready' ? network.data : null
  return (
    <>
      <PortalPageHead
        portal={portal}
        label="Dashboard"
        title="Institut de Développement Révolutionnaire"
        description="Bibliothèque, atelier d’écriture, académie de la pensée et réflexions sociétales."
      />
      <section className="portal-hero portal-hero--idr">
        <div>
          <span className="portal-eyebrow">IDR · Atelier intellectuel</span>
          <h2>« La pensée se forge en écrivant. »</h2>
          <p>Rédigez essais, manifestes et chartes. Suivez vos soumissions et votre parcours académique.</p>
        </div>
        <div className="portal-hero__badge"><img src={portal.logo} alt={`Logo ${portal.name}`} /></div>
      </section>
      <div className="portal-stats">
        <PortalStat icon={FileText} label="Travaux rédigés" value={list.length} note={`${list.filter((entry) => entry.status === 'brouillon').length} brouillon(s)`} />
        <PortalStat icon={GraduationCap} label="Parcours accessibles" value={courses.length} note="Académie de la pensée" />
        <PortalStat icon={Network} label="Réseau" value={net?.total ?? '—'} note="Relations de parrainage" />
        <PortalStat icon={Award} label="Grade" value={net ? gradeLabels[net.grade] : '—'} note="Selon votre dossier réel" />
      </div>
      <PortalShortcuts portal={portal} ids={['bibliotheque', 'atelier', 'soumissions', 'academie', 'progression']} />
    </>
  )
}

function IdrBibliotheque({ portal }: { portal: PortalConfig }) {
  return (
    <>
      <PortalPageHead portal={portal} label="Bibliothèque" title="Bibliothèque & textes fondateurs" description="Textes fondateurs, manifestes et chartes éthiques de l’Institut." />
      <PortalEmpty icon={Library} title="La bibliothèque n’est pas encore alimentée">
        <p>
          Aucun texte fondateur, manifeste ou charte n’est publié pour le moment. Les documents publiés par l’Institut
          apparaîtront ici avec leur auteur, leur date, leur version et leur résumé.
        </p>
      </PortalEmpty>
      <PortalNotice tone="info" title="Lecteur de document">
        <p>Le lecteur confortable avec sommaire et réglage de taille sera relié aux textes publiés. Aucun texte n’est simulé.</p>
      </PortalNotice>
    </>
  )
}

function IdrProgression({ portal, network }: { portal: PortalConfig; network: NetworkLoadable }) {
  return <PdhfPlanPanel portal={portal} network={network} focus={4} mode="plan" />
}

/* ---------- FRT ---------- */

function FrtDashboard({
  portal,
  entries,
  network,
}: {
  portal: PortalConfig
  entries: ReturnType<typeof usePortalEntries>
  network: NetworkLoadable
}) {
  const list = entriesForPortal(entries, 'frt')
  const net = network.kind === 'ready' ? network.data : null
  return (
    <>
      <PortalPageHead
        portal={portal}
        label="Dashboard"
        title="Fraternité"
        description="Arbitrage, éthique, médiation et solidarité au sein de l’écosystème HUMANET."
      />
      <section className="portal-hero portal-hero--frt">
        <div>
          <span className="portal-eyebrow">FRT · Fraternité</span>
          <h2>Équité, responsabilité et entraide</h2>
          <p>Déposez un dossier confidentiel et suivez son traitement.</p>
        </div>
        <div className="portal-hero__badge"><img src={portal.logo} alt={`Logo ${portal.name}`} /></div>
      </section>
      <div className="portal-stats">
        <PortalStat icon={Award} label="Grade" value={net ? gradeLabels[net.grade] : '—'} note="Selon votre dossier réel" />
        <PortalStat icon={MessageSquare} label="Mes dossiers" value={list.length} note={`${list.filter((entry) => entry.status !== 'brouillon').length} soumis`} />
        <PortalStat icon={Landmark} label="Palier validé" value="Non configuré" note="Paliers FRT à valider" />
        <PortalStat icon={Network} label="Réseau" value={net?.total ?? '—'} note="Relations de parrainage" />
      </div>
      <PortalShortcuts portal={portal} ids={['conseil', 'dossiers', 'reseau', 'paliers', 'solidarite', 'passerelle']} />
    </>
  )
}

function FrtReseau({ portal, network }: { portal: PortalConfig; network: NetworkLoadable }) {
  return (
    <>
      <PortalPageHead portal={portal} label="Réseau des Frères" title="Réseau des Frères" description="Relations de parrainage et progression de fraternité." />
      <PortalNetworkSummary network={network} portal={portal} />
      <PortalNotice tone="pending" title="Référentiel FRT non configuré">
        <p>
          Les paliers FRT 1 à FRT 4, les critères et les pièces justificatives ne sont pas encore définis par les
          responsables. Aucun palier n’est attribué automatiquement.
        </p>
      </PortalNotice>
    </>
  )
}

/* ---------- H-TRADE ---------- */

function HTradeDashboard({
  portal,
  workspace,
  lms,
}: {
  portal: PortalConfig
  workspace: WorkspaceLoadable
  lms: Loadable<LmsMemberSnapshot>
}) {
  const ws = workspace.kind === 'ready' ? workspace.data : null
  const courses = lms.kind === 'ready' ? lms.data.courses : []
  const certificates = courses.filter((course) => course.certificate).length
  return (
    <>
      <PortalPageHead
        portal={portal}
        label="Dashboard"
        title="H-TRADE · Humanet Trade"
        description="Espace de formation aux marchés financiers. Graphiques et cours réels via TradingView ; aucune opération réelle n’est activée."
      />
      <section className="portal-hero portal-hero--htrade">
        <div>
          <span className="portal-eyebrow">You Just Have to Believe</span>
          <h2>Terminal de formation H-TRADE</h2>
          <p>Académie CDHF, suivi des marchés et portefeuille Equity.</p>
        </div>
        <div className="portal-hero__badge"><img src={portal.logo} alt={`Logo ${portal.name}`} /></div>
      </section>
      <div className="portal-stats">
        <PortalStat icon={Globe2} label="Données de marché" value="TradingView" note="Graphiques et cours réels (widget)" />
        <PortalStat icon={Briefcase} label="Portefeuille Equity" value="Non connecté" note="Aucun prestataire autorisé" />
        <PortalStat icon={GraduationCap} label="Formations accessibles" value={courses.length} note="Académie CDHF" />
        <PortalStat icon={Award} label="Certificats" value={certificates} note="Obtenus après quiz" />
      </div>
      <PortalShortcuts portal={portal} ids={['trader', 'mindcoin', 'terminal', 'marches', 'academie', 'portefeuille']} />
      <HtradeChartsPanel />
      <PortalNotice tone="warning" title="Avertissement sur les risques">
        <p>
          Les activités de trading comportent un risque de perte. Aucun compte de trading réel, aucun paiement et
          aucune commission ne sont connectés. Les montants mentionnés dans les documents ne sont pas des revenus garantis.
        </p>
      </PortalNotice>
      {ws && ws.stages.length > 0 && (
        <p className="portal-muted">Étapes PDHF validées : {ws.stages.length}.</p>
      )}
    </>
  )
}

/* ---------- SAVE ---------- */

function SaveDashboard({
  portal,
  member,
  lms,
  allowed,
}: {
  portal: PortalConfig
  member: Member
  lms: Loadable<LmsMemberSnapshot>
  allowed: boolean
}) {
  if (!allowed) {
    return (
      <>
        <PortalPageHead portal={portal} label="Dashboard" title={portal.name} description={portal.mission} />
        <PortalAccessDenied portal={portal} />
      </>
    )
  }
  const courses = lms.kind === 'ready' ? lms.data.courses : []
  const enrolled = courses.filter((course) => course.enrolled)
  const completed = courses.filter((course) => course.completedAt)
  const certificates = courses.filter((course) => course.certificate)
  const inProgress = enrolled.filter((course) => !course.completedAt)
  return (
    <>
      <PortalPageHead
        portal={portal}
        label="Dashboard"
        title={`Bienvenue ${member.profile.firstName}`}
        description="Votre espace apprenant SAVE : formations, progression, quiz et certifications."
      />
      <section className="portal-hero portal-hero--save">
        <div>
          <span className="portal-eyebrow">SAVE · Académie premium</span>
          <h2>Formation continue et encadrement par des experts</h2>
          <p>Trading, art oratoire, intelligence artificielle, gestion d’entreprise et développement personnel.</p>
        </div>
        <div className="portal-hero__badge"><img src={portal.logo} alt={`Logo ${portal.name}`} /></div>
      </section>
      <div className="portal-stats">
        <PortalStat icon={BookOpen} label="Formations accessibles" value={courses.length} note="Catalogue publié" />
        <PortalStat icon={Activity} label="En cours" value={inProgress.length} note="Formations commencées" />
        <PortalStat icon={CheckCircle2} label="Terminées" value={completed.length} note="Parcours complets" />
        <PortalStat icon={Award} label="Certificats" value={certificates.length} note="Obtenus après quiz" />
      </div>
      <PortalShortcuts portal={portal} ids={['catalogue', 'domaines', 'certifications', 'documents', 'support']} />
      {lms.kind === 'error' && <div className="portal-alert" role="alert">{lms.message}</div>}
    </>
  )
}

const saveDomains: { name: string; description: string; icon: LucideIcon }[] = [
  { name: 'Trading', description: 'Bases des marchés, gestion du risque et discipline.', icon: LineChart },
  { name: 'Art oratoire', description: 'Prise de parole, structuration du propos et persuasion.', icon: MessageSquare },
  { name: 'Intelligence artificielle', description: 'Outils, usages et limites de l’intelligence artificielle.', icon: Sparkles },
  { name: 'Gestion d’entreprise', description: 'Organisation, pilotage et développement d’activité.', icon: Briefcase },
  { name: 'Développement personnel', description: 'Confiance, méthode et progression individuelle.', icon: UserRound },
]

function SaveDomaines({ portal }: { portal: PortalConfig }) {
  return (
    <>
      <PortalPageHead portal={portal} label="Domaines de formation" title="Cinq domaines de formation" description="Les domaines du centre CFHF. Les formations publiées sont dans le catalogue." />
      <div className="portal-domain-grid">
        {saveDomains.map((domain) => {
          const Icon = domain.icon
          return (
            <article className="portal-domain" key={domain.name}>
              <span className="portal-domain__icon"><Icon size={22} aria-hidden="true" /></span>
              <h2>{domain.name}</h2>
              <p>{domain.description}</p>
            </article>
          )
        })}
      </div>
      <div className="portal-link-row">
        <a className="portal-btn" href="#portail/save/catalogue">Ouvrir le catalogue des formations <ArrowRight size={14} aria-hidden="true" /></a>
      </div>
    </>
  )
}

function SaveCertifications({
  portal,
  lms,
}: {
  portal: PortalConfig
  lms: Loadable<LmsMemberSnapshot>
}) {
  if (lms.kind === 'loading') return <div className="portal-loading" role="status">Chargement de vos certifications…</div>
  if (lms.kind === 'error') return <div className="portal-alert" role="alert">{lms.message}</div>
  const certificates = lms.data.courses.filter((course) => course.certificate)
  return (
    <>
      <PortalPageHead portal={portal} label="Mes certifications" title="Certifications et attestations" description="Certificats délivrés uniquement lorsque les conditions de réussite du quiz sont vérifiées." />
      {certificates.length === 0 ? (
        <PortalEmpty icon={Award} title="Aucun certificat obtenu">
          <p>Réussissez le quiz d’une formation pour obtenir votre certificat. Aucun certificat n’est généré sans conditions remplies.</p>
        </PortalEmpty>
      ) : (
        <ul className="portal-cert-list">
          {certificates.map((course) => (
            <li key={course.id}>
              <span className="portal-cert-list__icon"><Award size={22} aria-hidden="true" /></span>
              <div>
                <strong>{course.title}</strong>
                <span>Formation SAVE</span>
                <small>Identifiant : {course.certificate?.code}</small>
                <small>Émis le {course.certificate ? formatLongDate(course.certificate.issuedAt) : '—'}</small>
              </div>
              <span className="portal-pill">Valide</span>
            </li>
          ))}
        </ul>
      )}
      <PortalNotice tone="pending" title="Téléchargement PDF et QR Code non activés">
        <p>
          Le certificat est enregistré dans votre espace avec son identifiant unique. L’export PDF et la vérification
          par QR Code ne sont pas encore disponibles. Un certificat ne peut pas être révoqué depuis cet écran.
        </p>
      </PortalNotice>
    </>
  )
}

/* ---------- Main ---------- */

export function MemberPortal({
  slug,
  section,
  member,
  network,
  workspace,
  busy,
  message,
  error,
  run,
  onUpdated,
  onRetry,
}: {
  slug: PortalSlug
  section: string
  member: Member
  network: NetworkLoadable
  workspace: WorkspaceLoadable
  busy: boolean
  message: string
  error: string
  run: RunWorkspaceCommand
  onUpdated: (member: Member) => void
  onRetry: () => void
}) {
  const portal = getPortal(slug)
  const ws = workspace.kind === 'ready' ? workspace.data : null
  const entries = usePortalEntries(slug === 'idr' || slug === 'frt' || slug === 'aw-plus')
  const lms = useLms(slug === 'save' || slug === 'sci-di' || slug === 'copro-hi' || slug === 'h-trade' || slug === 'idr')

  const gateState: 'open' | 'loading' | 'denied' | 'error' = portal.accessKey === null
    ? 'open'
    : ws ? (ws.access.includes(portal.accessKey) ? 'open' : 'denied')
      : workspace.kind === 'error' ? 'error' : 'loading'
  const allowed = gateState === 'open'

  const body = useMemo<ReactNode>(() => {
    if (gateState === 'loading' && section !== 'dashboard') {
      return <div className="portal-loading" role="status">Vérification de votre accès à {portal.name}…</div>
    }
    if (gateState === 'error' && section !== 'dashboard') {
      return (
        <div className="portal-alert" role="alert">
          {workspace.kind === 'error' ? workspace.message : 'Votre accès est momentanément indisponible.'}
          <button className="portal-btn portal-btn--ghost" type="button" onClick={onRetry}>Réessayer</button>
        </div>
      )
    }
    if (gateState === 'denied' && section !== 'dashboard') return <PortalAccessDenied portal={portal} />

    switch (slug) {
      case 'lifebank':
        if (section === 'dashboard') return <LifeBankDashboard portal={portal} member={member} network={network} workspace={workspace} />
        if (section === 'identite') return <ProfileView member={member} network={network} onUpdated={onUpdated} />
        if (section === 'kyc') return <KycView member={member} portal={portal} />
        if (section === 'reseau') return <MemberNetwork networkState={network} onRetry={onRetry} />
        if (section === 'genealogie') return <MemberGenealogy />
        if (section === 'grades') return <BadgesView network={network} workspace={workspace} />
        if (section === 'mindcoin') return <MindCoinPanel portal={portal} />
        if (section === 'remuneration') return <PdhfPlanPanel portal={portal} network={network} focus={1} mode="plan" />
        if (section === 'chemin') return <PdhfPlanPanel portal={portal} network={network} focus={1} mode="work" />
        if (section === 'transactions') {
          return (
            <PendingFeature
              portal={portal}
              label="Transactions & justificatifs"
              title="Transactions et justificatifs"
              description="Historique des opérations enregistrées avec référence, date et statut."
              bullets={[
                'Aucune transaction ni aucun paiement n’est enregistré pour votre compte.',
                'Les reçus et justificatifs ne seront affichés qu’après validation d’un service de paiement.',
                'Aucun paiement ou confirmation n’est inventé.',
              ]}
            />
          )
        }
        if (section === 'notifications') return <PortalCommunications workspace={workspace} portal={portal} />
        if (section === 'documents') return <PortalDocumentsEmpty portal={portal} />
        if (section === 'assistance') return <AssistanceView />
        if (section === 'parametres') return <SettingsView member={member} network={network} onUpdated={onUpdated} />
        return null

      case 'copro-hi':
        if (section === 'dashboard') return <CoproDashboard portal={portal} workspace={workspace} lms={lms} allowed={allowed} />
        if (section === 'reality-studio') {
          return (
            <>
              <PortalPageHead portal={portal} label="Reality Studio" title="Reality Studio" description="Parcours, modules, leçons et quiz de formation." />
              <PortalNotice tone="info" title="Contenus de formation et de développement personnel">
                <p>Les activités proposées sont des contenus de formation. Elles ne constituent ni un diagnostic ni un suivi psychologique ou médical.</p>
              </PortalNotice>
              <MemberLms member={member} />
            </>
          )
        }
        if (section === 'projets') {
          return (
            <>
              <PortalPageHead portal={portal} label="Mes quatre projets" title="Mes quatre projets" description="Enregistrez vos projets, leurs objectifs et leur plan de travail." />
              <ProjectsView workspace={workspace} busy={busy} message={message} error={error} run={run} />
            </>
          )
        }
        if (section === 'progression') return <CoproProgression portal={portal} workspace={workspace} lms={lms} />
        if (section === 'plan') return <PdhfPlanPanel portal={portal} network={network} focus={4} mode="plan" />
        if (section === 'ressources') {
          return (
            <>
              <PortalPageHead portal={portal} label="Ressources" title="Ressources COPRO-HI" description="Ressources publiées pour les programmes de réflexion." />
              <ResourcesPanel portal={portal} workspace={workspace} onlyPortal="save" />
            </>
          )
        }
        if (section === 'documents') return <PortalCommunications workspace={workspace} portal={portal} />
        if (section === 'parametres') return <SettingsView member={member} network={network} onUpdated={onUpdated} />
        return null

      case 'aw-plus':
        if (section === 'dashboard') return <AwDashboard portal={portal} workspace={workspace} entries={entries} />
        if (section === 'catalogue') {
          return (
            <>
              <PortalPageHead portal={portal} label="Catalogue habitat" title="Catalogue des projets habitat" description="Galerie des projets architecturaux publiés par AW+." />
              <PortalEmpty icon={Building2} title="Aucun projet publié">
                <p>Le catalogue habitat est en cours de constitution. Aucun projet fictif n’est affiché. Les projets publiés apparaîtront ici avec leur image, leur référence et leur statut.</p>
              </PortalEmpty>
              <PortalNotice tone="info" title="Plans, modélisations 3D et fiches techniques">
                <p>Les galeries de plans, les modélisations 3D et les documents PDF seront rattachés aux fiches projet publiées par AW+.</p>
              </PortalNotice>
            </>
          )
        }
        if (section === 'projets') {
          return (
            <PortalEntriesPanel
              portal="aw-plus"
              types={entryTypes['aw-plus']}
              controller={entries}
              heading="Mes demandes AW+"
              intro="Déposez une demande de conception architecturale, d’urbanisme ou d’infrastructure."
              typeLabel="Type de demande"
              titleLabel="Nom du projet ou de la demande"
              bodyLabel="Description, objectifs et localisation"
              placeholder="Décrivez le besoin, le contexte et les caractéristiques connues."
            />
          )
        }
        if (section === 'urbanisme') {
          return (
            <PendingFeature
              portal={portal}
              label="Urbanisme & infrastructures"
              title="Urbanisme et infrastructures"
              description="Opérations territoriales, fiches de zones et étapes de développement."
              bullets={[
                'Carte des projets territoriaux et fiches de zones.',
                'Description des opérations et documents associés.',
                'État d’avancement et responsables des opérations.',
              ]}
            />
          )
        }
        if (section === 'chantiers') {
          return (
            <PendingFeature
              portal={portal}
              label="Suivi des chantiers"
              title="Suivi des chantiers"
              description="Étapes, jalons, photos datées et rapports de terrain."
              bullets={[
                'Vue liste et vue chronologique des chantiers.',
                'Avancement calculé à partir des tâches renseignées.',
                'Aucun chantier fictif n’est présenté comme une réalisation réelle.',
              ]}
            />
          )
        }
        if (section === 'reseau') {
          return (
            <>
              <PortalPageHead portal={portal} label="Réseau AW+" title="Réseau AW+" description="Membres, rôles et responsabilités dans les projets." />
              <PortalEmpty icon={Network} title="Aucun membre AW+ référencé">
                <p>Les rôles et responsabilités dans les projets AW+ ne sont pas encore configurés.</p>
              </PortalEmpty>
              <PortalNotice tone="pending" title="Règles de réseau non définies">
                <p>Les critères de qualification et les règles de commission ne sont pas inventés. Ils seront configurés par un administrateur habilité.</p>
              </PortalNotice>
            </>
          )
        }
        if (section === 'plan') return <PdhfPlanPanel portal={portal} network={network} focus={4} mode="plan" />
        if (section === 'documents') return <PortalCommunications workspace={workspace} portal={portal} />
        if (section === 'parametres') return <SettingsView member={member} network={network} onUpdated={onUpdated} />
        return null

      case 'sci-di':
        if (section === 'dashboard') return <SciDiDashboard portal={portal} workspace={workspace} lms={lms} allowed={allowed} />
        if (section === 'laboratoire') return <SciDiLaboratoire portal={portal} member={member} workspace={workspace} />
        if (section === 'publications') {
          return (
            <>
              <PortalPageHead portal={portal} label="Publications & revues" title="Publications et revues" description="Articles, publications et revues scientifiques de SCI-DI." />
              <ResourcesPanel portal={portal} workspace={workspace} onlyPortal="sci-di" />
            </>
          )
        }
        if (section === 'donnees') {
          return (
            <PendingFeature
              portal={portal}
              label="Base dimensionnelle"
              title="Base de données dimensionnelles"
              description="Bibliothèque scientifique : articles, auteurs, catégories, mots-clés et fichiers PDF."
              bullets={[
                'Recherche avancée et filtres par domaine, auteur et catégorie.',
                'Résumés, références bibliographiques et fichiers PDF.',
                'Aucune publication n’est simulée tant que la base n’est pas alimentée.',
              ]}
            />
          )
        }
        if (section === 'validation') return <ValidationView portal={portal} member={member} network={network} workspace={workspace} />
        if (section === 'plan') return <PdhfPlanPanel portal={portal} network={network} focus={4} mode="plan" />
        if (section === 'documents') return <PortalCommunications workspace={workspace} portal={portal} />
        if (section === 'parametres') return <SettingsView member={member} network={network} onUpdated={onUpdated} />
        return null

      case 'idr':
        if (section === 'dashboard') return <IdrDashboard portal={portal} entries={entries} lms={lms} network={network} />
        if (section === 'bibliotheque') return <IdrBibliotheque portal={portal} />
        if (section === 'atelier') {
          return (
            <PortalEntriesPanel
              portal="idr"
              types={entryTypes.idr}
              controller={entries}
              heading="Atelier d’écriture & idéation"
              intro="Créez un travail, rédigez-le et soumettez-le à l’Institut."
              titleLabel="Titre du travail"
              bodyLabel="Texte (titres, listes et citations en Markdown simple)"
              placeholder="Rédigez votre essai, manifeste ou charte."
            />
          )
        }
        if (section === 'soumissions') {
          return (
            <PortalEntriesPanel
              portal="idr"
              types={entryTypes.idr}
              controller={entries}
              heading="Mes soumissions"
              intro="Retrouvez tous vos travaux IDR et leur statut."
              showForm={false}
            />
          )
        }
        if (section === 'academie') {
          return (
            <>
              <PortalPageHead portal={portal} label="Académie de la pensée" title="Académie de la pensée" description="Cours théoriques, leçons, exercices, quiz et progression." />
              <MemberLms member={member} />
            </>
          )
        }
        if (section === 'progression') return <IdrProgression portal={portal} network={network} />
        if (section === 'documents') return <PortalCommunications workspace={workspace} portal={portal} />
        if (section === 'parametres') return <SettingsView member={member} network={network} onUpdated={onUpdated} />
        return null

      case 'frt':
        if (section === 'dashboard') return <FrtDashboard portal={portal} entries={entries} network={network} />
        if (section === 'conseil') {
          return (
            <>
              <PortalPageHead portal={portal} label="Conseil & éthique" title="Conseil d’Arbitrage & Éthique" description="Charte de justice, principes d’équité, règlements et procédures." />
              <PortalEmpty icon={Scale} title="Charte non publiée">
                <p>La charte de justice, les règlements et les procédures du Conseil d’Arbitrage & Éthique ne sont pas encore publiés.</p>
              </PortalEmpty>
              <PortalNotice tone="info" title="Documents de référence">
                <p>La composition des organes habilités et les documents de référence seront affichés ici après publication officielle.</p>
              </PortalNotice>
            </>
          )
        }
        if (section === 'dossiers') {
          return (
            <PortalEntriesPanel
              portal="frt"
              types={entryTypes.frt}
              controller={entries}
              heading="Dossiers & médiation"
              intro="Déposez un dossier confidentiel et suivez son traitement."
              typeLabel="Type de dossier"
              titleLabel="Objet du dossier"
              bodyLabel="Description des faits et personnes concernées"
              notice="Les dossiers d’arbitrage sont hautement confidentiels. Votre dossier n’est visible que par vous. Ne saisissez pas de données de santé ou de pièces d’identité dans le texte."
            />
          )
        }
        if (section === 'reseau') return <FrtReseau portal={portal} network={network} />
        if (section === 'paliers') return <PdhfPlanPanel portal={portal} network={network} focus={5} mode="plan" />
        if (section === 'solidarite') {
          return (
            <PendingFeature
              portal={portal}
              label="Fonds de solidarité"
              title="Fonds de solidarité"
              description="Initiatives publiées, besoins documentés et rapports de transparence."
              bullets={[
                'Aucune contribution n’est présentée comme reçue avant confirmation réelle.',
                'Les dépenses justifiées et bénéficiaires seront publiés selon les droits.',
                'Aucun paiement ni collecte n’est activé depuis cet espace.',
              ]}
            />
          )
        }
        if (section === 'passerelle') return <PdhfPlanPanel portal={portal} network={network} focus={5} mode="work" />
        if (section === 'documents') return <PortalCommunications workspace={workspace} portal={portal} />
        if (section === 'parametres') return <SettingsView member={member} network={network} onUpdated={onUpdated} />
        return null

      case 'h-trade':
        if (section === 'dashboard') return <HTradeDashboard portal={portal} workspace={workspace} lms={lms} />
        if (section === 'trader') return <TraderTable portal={portal} />
        if (section === 'mindcoin') return <MindCoinPanel portal={portal} />
        if (section === 'plan') return <PdhfPlanPanel portal={portal} network={network} focus={6} mode="plan" />
        if (section === 'terminal') return <MarketTerminalPanel portal={portal} />
        if (section === 'marches') return <MarketInstrumentsPanel portal={portal} />
        if (section === 'surveillance') return <MarketWatchlistPanel portal={portal} />
        if (section === 'academie') {
          return (
            <>
              <PortalPageHead portal={portal} label="Académie CDHF" title="Académie CDHF · 14 étapes" description="Parcours pédagogique structuré en 14 étapes." />
              <PortalNotice tone="pending" title="Structure des 14 étapes à administrer">
                <p>
                  Le contenu officiel des 14 étapes n’est pas fourni. Les formations réellement publiées dans le
                  catalogue de formation sont affichées ci-dessous. Aucun contenu n’est inventé.
                </p>
              </PortalNotice>
              <MemberLms member={member} />
            </>
          )
        }
        if (section === 'portefeuille') {
          return (
            <PendingFeature
              portal={portal}
              label="Portefeuille Equity"
              title="Portefeuille Equity"
              description="Capital confirmé, positions et commissions validées."
              bullets={[
                'Statut : non connecté. Aucun prestataire de trading autorisé n’est intégré.',
                'Les montants de 750 USD × N mentionnés dans les documents ne sont pas des revenus garantis.',
                'Aucun portefeuille fictif n’est présenté comme réel.',
              ]}
            />
          )
        }
        if (section === 'historique') {
          return (
            <PendingFeature
              portal={portal}
              label="Historique des opérations"
              title="Historique des opérations"
              description="Opérations financières enregistrées et journal d’audit."
              bullets={[
                'Aucune opération financière n’est enregistrée pour votre compte.',
                'La protection contre les doubles soumissions et la confirmation renforcée seront activées avec le service.',
                'Aucune opération n’est simulée.',
              ]}
            />
          )
        }
        if (section === 'documents') return <PortalCommunications workspace={workspace} portal={portal} />
        if (section === 'support') return <AssistanceView />
        if (section === 'parametres') return <SettingsView member={member} network={network} onUpdated={onUpdated} />
        return null

      case 'save':
        if (section === 'dashboard') return <SaveDashboard portal={portal} member={member} lms={lms} allowed={allowed} />
        if (section === 'catalogue') {
          return (
            <>
              <PortalPageHead portal={portal} label="Catalogue des formations" title="Catalogue des formations" description="Formations publiées, lecteur vidéo, texte et PDF, progression et quiz." />
              <MemberLms member={member} />
            </>
          )
        }
        if (section === 'domaines') return <SaveDomaines portal={portal} />
        if (section === 'plan') return <PdhfPlanPanel portal={portal} network={network} focus={1} mode="plan" />
        if (section === 'certifications') return <SaveCertifications portal={portal} lms={lms} />
        if (section === 'documents') return <PortalCommunications workspace={workspace} portal={portal} />
        if (section === 'support') return <AssistanceView />
        if (section === 'parametres') return <SettingsView member={member} network={network} onUpdated={onUpdated} />
    }
    return null
  }, [slug, section, portal, gateState, member, network, workspace, lms, entries, busy, message, error, run, onUpdated, onRetry, allowed])

  return <div className={`portal-view portal-view--${slug}`}>{body}</div>
}
