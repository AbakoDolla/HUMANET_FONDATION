import { useEffect, useState, type FormEvent } from 'react'

import { WorkspaceAdministration } from '@/components/WorkspaceAdministration'
import { LearningWorkspace } from '@/components/LearningWorkspace'
import { participantJourney } from '@/data/program'
import { getWorkspace, PortalError, updateWorkspace } from '@/lib/portal-api'
import type { Workspace, WorkspaceCommand } from '@/lib/workspace-schema'

type RunCommand = (command: WorkspaceCommand) => Promise<boolean>
type Project = Workspace['projects'][number]
type WorkspaceState =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; workspace: Workspace }

function ProjectEditor({ project, busy, run }: { project?: Project; busy: boolean; run: RunCommand }) {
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

function ProjectTasks({ project, busy, run }: { project: Project; busy: boolean; run: RunCommand }) {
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

function Projects({ workspace, busy, run }: { workspace: Workspace; busy: boolean; run: RunCommand }) {
  return (
    <section className="member-section workspace" aria-labelledby="workspace-projects-title">
      <h3 id="workspace-projects-title">Mes projets · COPRO-HI</h3>
      {!workspace.access.includes('copro-ai') ? (
        <p>Un responsable doit vous attribuer l’accès avant l’enregistrement d’un projet.</p>
      ) : (
        <>
          <p>Décrivez et organisez vos projets. Les fonctions de financement et les documents joints ne sont pas disponibles.</p>
          <ProjectEditor busy={busy} run={run} />
          {workspace.projects.length === 0 && <p>Aucun projet enregistré pour le moment.</p>}
          {workspace.projects.map((project) => (
            <details className="workspace-panel" key={project.id}>
              <summary>{project.title}</summary>
              {project.category && <p>Catégorie : {project.category}</p>}
              <p className="workspace-text">{project.description}</p>
              {project.objectives && <p className="workspace-text">Objectifs : {project.objectives}</p>}
              <ProjectEditor project={project} busy={busy} run={run} />
              <ProjectTasks project={project} busy={busy} run={run} />
            </details>
          ))}
        </>
      )}
    </section>
  )
}

function Learning({ workspace }: { workspace: Workspace }) {
  const learningPortals = [
    { portal: 'save', name: 'SAVE' },
    { portal: 'sci-di', name: 'SCI-DI' },
  ] as const

  return (
    <section className="member-section workspace" aria-labelledby="workspace-learning-title">
      <h3 id="workspace-learning-title">Mes ressources de formation</h3>
      {learningPortals.map(({ portal, name }) => {
        const allowed = workspace.access.includes(portal)
        const resources = workspace.resources.filter((resource) => resource.portal === portal)
        return (
          <details className="workspace-panel" key={portal}>
            <summary>{name}</summary>
            {!allowed ? <p>L’accès aux ressources est attribué par un responsable.</p> : (
              resources.length === 0 ? <p>Aucune ressource n’a encore été publiée pour cet espace.</p> : (
                resources.map((resource) => (
                  <article className="workspace-publication" key={resource.id}>
                    <h4>{resource.title}</h4>
                    <p className="workspace-text">{resource.body}</p>
                  </article>
                ))
              )
            )}
          </details>
        )
      })}
      <p>Les attestations ne sont pas encore disponibles.</p>
    </section>
  )
}

export function MemberWorkspace() {
  const [state, setState] = useState<WorkspaceState>({ kind: 'loading' })
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    getWorkspace()
      .then((workspace) => { if (active) setState({ kind: 'ready', workspace }) })
      .catch((failure: unknown) => {
        if (active) setState({
          kind: 'error',
          message: failure instanceof PortalError ? failure.message : 'Votre espace est momentanément indisponible.',
        })
      })
    return () => { active = false }
  }, [])

  const run: RunCommand = async (command) => {
    if (busy) return false
    setBusy(true)
    setMessage('')
    setError('')
    try {
      await updateWorkspace(command)
    } catch (failure) {
      setError(failure instanceof PortalError ? failure.message : 'La modification n’a pas pu être enregistrée.')
      setBusy(false)
      return false
    }
    try {
      setState({ kind: 'ready', workspace: await getWorkspace() })
      setMessage('La modification a été enregistrée.')
    } catch {
      setState({ kind: 'error', message: 'La modification a été enregistrée, mais les informations n’ont pas pu être actualisées. Rechargez la page.' })
    } finally {
      setBusy(false)
    }
    return true
  }

  if (state.kind === 'loading') return <p role="status">Chargement du parcours et des espaces autorisés…</p>
  if (state.kind === 'error') {
    return <div className="portal-alert" role="alert">{state.message} <button type="button" className="text-link" onClick={() => window.location.reload()}>Réessayer</button></div>
  }

  const { workspace } = state
  return (
    <>
      {error && <div className="portal-alert" role="alert">{error}</div>}
      {message && <div className="portal-feedback" role="status">{message}</div>}
      <section className="member-section workspace" aria-labelledby="workspace-journey-title">
        <h3 id="workspace-journey-title">Mon parcours PDHF</h3>
        <p>Les validations sont enregistrées par les responsables selon les critères du programme.</p>
        <ol className="workspace-journey">
          {participantJourney.map((stage, index) => (
            <li key={stage.title}>
              <span>{stage.title}</span>
              <strong>{index === 11 ? 'Service financier fermé' : workspace.stages.includes(index + 1) ? 'Validée' : 'À valider'}</strong>
            </li>
          ))}
        </ol>
      </section>
      <Learning workspace={workspace} />
      <LearningWorkspace portal="save" canLearn={workspace.access.includes('save')} canManage={workspace.permissions.includes('programme')} />
      <LearningWorkspace portal="sci-di" canLearn={workspace.access.includes('sci-di')} canManage={workspace.permissions.includes('programme')} />
      <Projects workspace={workspace} busy={busy} run={run} />
      <section className="member-section workspace" aria-labelledby="workspace-announcements-title">
        <h3 id="workspace-announcements-title">Annonces aux membres</h3>
        {workspace.announcements.length === 0 && <p>Aucune annonce publiée pour le moment.</p>}
        {workspace.announcements.map((announcement) => (
          <article className="workspace-publication" key={announcement.id}>
            <h4>{announcement.title}</h4>
            <p className="workspace-text">{announcement.body}</p>
          </article>
        ))}
        <p>La messagerie, les courriels et les notifications automatiques ne sont pas encore disponibles.</p>
      </section>
      <WorkspaceAdministration workspace={workspace} busy={busy} run={run} />
    </>
  )
}
