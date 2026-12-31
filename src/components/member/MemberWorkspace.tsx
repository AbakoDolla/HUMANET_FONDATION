import { useState, type FormEvent } from 'react'
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  FolderKanban,
  Lock,
  ListChecks,
  Plus,
} from 'lucide-react'

import { LearningWorkspace } from '@/components/LearningWorkspace'
import { MemberLms } from '@/components/member/MemberLms'
import type { Member } from '@/lib/member-schema'
import {
  type RunWorkspaceCommand,
  type WorkspaceLoadable,
} from '@/lib/member-format'
import type { Workspace, WorkspaceCommand } from '@/lib/workspace-schema'

type Project = Workspace['projects'][number]

function ProjectEditor({ project, busy, run }: { project?: Project; busy: boolean; run: RunWorkspaceCommand }) {
  const [title, setTitle] = useState(project?.title ?? '')
  const [category, setCategory] = useState(project?.category ?? '')
  const [description, setDescription] = useState(project?.description ?? '')
  const [objectives, setObjectives] = useState(project?.objectives ?? '')

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const fields = { title, category, description, objectives }
    const command: WorkspaceCommand = project
      ? { kind: 'project-update', projectId: project.id, ...fields }
      : { kind: 'project-create', ...fields }
    if (await run(command) && !project) {
      setTitle('')
      setCategory('')
      setDescription('')
      setObjectives('')
    }
  }

  return (
    <details className="workspace-panel">
      <summary>{project ? 'Modifier le dossier' : 'Enregistrer un projet'}</summary>
      <form className="workspace-form" onSubmit={(event) => { void save(event) }}>
        <label>Nom du projet<input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={120} required /></label>
        <label>Catégorie, si utile<input value={category} onChange={(event) => setCategory(event.target.value)} maxLength={80} /></label>
        <label>Description<textarea value={description} onChange={(event) => setDescription(event.target.value)} maxLength={1000} required /></label>
        <label>Objectifs, si définis<textarea value={objectives} onChange={(event) => setObjectives(event.target.value)} maxLength={500} /></label>
        <button className="button button--primary" disabled={busy}>{project ? 'Enregistrer les modifications' : 'Créer le dossier'}</button>
      </form>
    </details>
  )
}

function ProjectTasks({ project, busy, run }: { project: Project; busy: boolean; run: RunWorkspaceCommand }) {
  const [title, setTitle] = useState('')
  const [dueDate, setDueDate] = useState('')

  const addTask = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (await run({ kind: 'task-create', projectId: project.id, title, dueDate: dueDate || null })) {
      setTitle('')
      setDueDate('')
    }
  }

  return (
    <div className="workspace-group">
      <strong>Plan de travail</strong>
      {project.tasks.length === 0 && <p>Ajoutez une tâche pour commencer à organiser ce projet.</p>}
      <ul className="workspace-tasks">
        {project.tasks.map((task) => (
          <li key={task.id}>
            <label>
              <input type="checkbox" checked={task.completed} disabled={busy} onChange={(event) => {
                void run({ kind: 'task-toggle', taskId: task.id, completed: event.target.checked })
              }} />
              <span>{task.title}{task.dueDate && ` · échéance ${task.dueDate.split('-').reverse().join('/')}`}</span>
            </label>
          </li>
        ))}
      </ul>
      <form className="workspace-form" onSubmit={(event) => { void addTask(event) }}>
        <label>Nouvelle tâche<input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={160} required /></label>
        <label>Échéance facultative<input type="date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} /></label>
        <button className="button button--primary" disabled={busy}>Ajouter la tâche</button>
      </form>
    </div>
  )
}

export function FormationsView({ workspace, member }: { workspace: WorkspaceLoadable; member: Member }) {
  const ws = workspace.kind === 'ready' ? workspace.data : null
  const learningPortals = [
    { portal: 'save', name: 'SAVE', fullName: 'Secret Analytical Vision of Environnement' },
    { portal: 'sci-di', name: 'SCI-DI', fullName: 'Science dimensionnelle' },
  ] as const

  return (
    <div className="m-page">
      <header className="m-page-head">
        <div>
          <span className="m-eyebrow">Formation</span>
          <h1>Mes formations</h1>
          <p>Accédez aux ressources, exercices et évaluations de vos espaces autorisés.</p>
        </div>
      </header>

      <MemberLms member={member} />

      {workspace.kind === 'loading' && <div className="m-card m-state" role="status">Chargement de vos formations…</div>}
      {workspace.kind === 'error' && <div className="portal-alert" role="alert">{workspace.message}</div>}

      {ws && (
        <>
          <div className="m-grid m-grid--two">
            {learningPortals.map(({ portal, name, fullName }) => {
              const allowed = ws.access.includes(portal)
              const resources = ws.resources.filter((resource) => resource.portal === portal)
              return (
                <article className="m-card" key={portal}>
                  <div className="m-card__head">
                    <div>
                      <span className="m-eyebrow">Centre de formation CFHF</span>
                      <h2>{name}</h2>
                      <p>{fullName}</p>
                    </div>
                    <span className={`m-access m-access--${allowed ? 'open' : 'restricted'}`}>
                      {allowed ? <CheckCircle2 size={13} aria-hidden="true" /> : <Lock size={12} aria-hidden="true" />}
                      {allowed ? 'Accès ouvert' : 'Accès non autorisé'}
                    </span>
                  </div>
                  {!allowed ? (
                    <p className="m-empty">L’accès aux ressources est attribué par un responsable. Aucun contenu n’est visible sans autorisation.</p>
                  ) : (
                    <>
                      <p className="m-note"><BookOpen size={15} aria-hidden="true" /> {resources.length} ressource{resources.length > 1 ? 's' : ''} publiée{resources.length > 1 ? 's' : ''}.</p>
                      {resources.length === 0 ? (
                        <p className="m-empty">Aucune ressource n’a encore été publiée pour cet espace.</p>
                      ) : (
                        <ul className="m-announcements">
                          {resources.map((resource) => (
                            <li key={resource.id}>
                              <div className="m-announcements__head">
                                <h3>{resource.title}</h3>
                              </div>
                              <p className="workspace-text">{resource.body}</p>
                            </li>
                          ))}
                        </ul>
                      )}
                    </>
                  )}
                </article>
              )
            })}
          </div>

          <LearningWorkspace portal="save" canLearn={ws.access.includes('save')} canManage={ws.permissions.includes('programme')} />
          <LearningWorkspace portal="sci-di" canLearn={ws.access.includes('sci-di')} canManage={ws.permissions.includes('programme')} />

          <div className="m-card m-info-banner">
            <span className="m-info-banner__icon"><Lock size={18} aria-hidden="true" /></span>
            <div>
              <strong>Attestations et certificats</strong>
              <p>Les attestations ne sont pas encore disponibles. Une appréciation d’exercice ne valide pas automatiquement une étape du parcours.</p>
            </div>
          </div>
        </>
      )}
    </div>
  )
}

export function ProjectsView({
  workspace,
  busy,
  message,
  error,
  run,
}: {
  workspace: WorkspaceLoadable
  busy: boolean
  message: string
  error: string
  run: RunWorkspaceCommand
}) {
  const ws = workspace.kind === 'ready' ? workspace.data : null
  const projects = ws?.projects ?? []
  const finished = projects.filter((project) => project.tasks.length > 0 && project.tasks.every((task) => task.completed)).length
  const pending = projects.filter((project) => project.tasks.length === 0).length
  const inProgress = projects.length - finished - pending

  return (
    <div className="m-page">
      <header className="m-page-head">
        <div>
          <span className="m-eyebrow">COPRO-HI</span>
          <h1>Mes projets</h1>
          <p>Enregistrez vos projets, définissez leurs objectifs et suivez leur plan de travail.</p>
        </div>
      </header>

      {error && <div className="portal-alert" role="alert">{error}</div>}
      {message && <div className="portal-feedback" role="status">{message}</div>}
      {workspace.kind === 'loading' && <div className="m-card m-state" role="status">Chargement de vos projets…</div>}
      {workspace.kind === 'error' && <div className="portal-alert" role="alert">{workspace.message}</div>}

      {ws && (
        <>
          <div className="m-stats">
            <div className="m-stat"><span className="m-stat__icon m-stat__icon--blue"><FolderKanban size={19} aria-hidden="true" /></span><div><span>Projets</span><strong>{projects.length}</strong><small>Total enregistré</small></div></div>
            <div className="m-stat"><span className="m-stat__icon m-stat__icon--cyan"><ListChecks size={19} aria-hidden="true" /></span><div><span>En cours</span><strong>{inProgress}</strong><small>Avec tâches ouvertes</small></div></div>
            <div className="m-stat"><span className="m-stat__icon m-stat__icon--green"><CheckCircle2 size={19} aria-hidden="true" /></span><div><span>Terminés</span><strong>{finished}</strong><small>Toutes les tâches sont faites</small></div></div>
            <div className="m-stat"><span className="m-stat__icon m-stat__icon--gold"><Plus size={19} aria-hidden="true" /></span><div><span>En attente</span><strong>{pending}</strong><small>Sans plan de travail</small></div></div>
          </div>

          {!ws.access.includes('copro-ai') ? (
            <section className="m-card m-info-banner">
              <span className="m-info-banner__icon"><Lock size={18} aria-hidden="true" /></span>
              <div>
                <strong>Accès COPRO-HI non autorisé.</strong>
                <p>Un responsable doit vous attribuer l’accès avant l’enregistrement d’un projet. Aucune donnée de projet n’est visible sans autorisation.</p>
              </div>
            </section>
          ) : (
            <>
              <section className="m-card" aria-labelledby="new-project-title">
                <div className="m-card__head">
                  <div>
                    <span className="m-eyebrow">Nouveau projet</span>
                    <h2 id="new-project-title">Enregistrer un projet</h2>
                    <p>Les fonctions de financement et les documents joints ne sont pas disponibles.</p>
                  </div>
                </div>
                <ProjectEditor busy={busy} run={run} />
              </section>

              {projects.length === 0 ? (
                <div className="m-card m-state">
                  <p>Aucun projet enregistré pour le moment. Créez votre premier dossier ci-dessus.</p>
                </div>
              ) : (
                <div className="m-project-list">
                  {projects.map((project) => {
                    const done = project.tasks.filter((task) => task.completed).length
                    const percent = project.tasks.length === 0 ? 0 : Math.round((done / project.tasks.length) * 100)
                    return (
                      <article className="m-card m-project" key={project.id}>
                        <div className="m-project__head">
                          <div>
                            {project.category && <span className="m-eyebrow">{project.category}</span>}
                            <h2>{project.title}</h2>
                          </div>
                          <span className="m-progress-pill">{done} / {project.tasks.length} tâches</span>
                        </div>
                        <p className="workspace-text">{project.description}</p>
                        {project.objectives && <p className="m-note">Objectifs : {project.objectives}</p>}
                        <div className="m-progress" aria-hidden="true"><span style={{ width: `${percent}%` }} /></div>
                        <ProjectEditor project={project} busy={busy} run={run} />
                        <ProjectTasks project={project} busy={busy} run={run} />
                      </article>
                    )
                  })}
                </div>
              )}

              {ws.projects.length === 0 && (
                <a className="m-pill-link m-pill-link--dark" href="#progression">Voir mon parcours PDHF <ArrowRight size={14} aria-hidden="true" /></a>
              )}
            </>
          )}
        </>
      )}
    </div>
  )
}
