import { useState, type FormEvent } from 'react'

import { participantJourney } from '@/data/program'
import type { Workspace, WorkspaceCommand, WorkspacePortal } from '@/lib/workspace-schema'

type RunCommand = (command: WorkspaceCommand) => Promise<boolean>
type Candidate = Workspace['applications'][number]

const statuses = [
  { value: 'soumise', label: 'Soumise' },
  { value: 'en_cours', label: 'En cours d’étude' },
  { value: 'acceptee', label: 'Acceptée' },
  { value: 'refusee', label: 'Non retenue' },
] as const

const portals: { value: WorkspacePortal; label: string }[] = [
  { value: 'save', label: 'SAVE : ressources et exercices' },
  { value: 'sci-di', label: 'SCI-DI : ressources et exercices' },
  { value: 'copro-ai', label: 'COPRO-HI : projets' },
]

function CandidateCard({ candidate, busy, run }: { candidate: Candidate; busy: boolean; run: RunCommand }) {
  const [statusChoice, setStatusChoice] = useState<{ from: Candidate['status']; value: Candidate['status'] } | null>(null)
  const [stage, setStage] = useState(1)
  const status = statusChoice?.from === candidate.status ? statusChoice.value : candidate.status

  return (
    <details className="workspace-card">
      <summary>{candidate.firstName} {candidate.lastName} · {candidate.humanetId}</summary>
      <dl className="member-details">
        <div><dt>Adresse électronique</dt><dd>{candidate.email}</dd></div>
        <div><dt>Téléphone</dt><dd>{candidate.phone}</dd></div>
        <div><dt>Date de naissance</dt><dd>{candidate.birthDate.split('-').reverse().join('/')}</dd></div>
        <div><dt>Ville et pays</dt><dd>{candidate.city}, {candidate.country}</dd></div>
      </dl>
      <form className="workspace-form" onSubmit={(event) => {
        event.preventDefault()
        void run({ kind: 'application-status', userId: candidate.userId, status })
      }}>
        <label>
          Statut de la candidature
          <select value={status} onChange={(event) => {
            const option = statuses.find((item) => item.value === event.target.value)
            if (option) setStatusChoice({ from: candidate.status, value: option.value })
          }}>
            {statuses.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
          </select>
        </label>
        <button className="button button--primary" disabled={busy || status === candidate.status}>Enregistrer le statut</button>
      </form>

      <div className="workspace-group">
        <strong>Accès attribués par un responsable</strong>
        {portals.map((portal) => {
          const granted = candidate.access.includes(portal.value)
          return (
            <div className="workspace-row" key={portal.value}>
              <span>{portal.label} : {granted ? 'autorisé' : 'non autorisé'}</span>
              <button type="button" className="text-link" disabled={busy} onClick={() => {
                void run({ kind: 'access-change', userId: candidate.userId, portal: portal.value, granted: !granted })
              }}>
                {granted ? 'Retirer l’accès' : 'Autoriser'}
              </button>
            </div>
          )
        })}
      </div>

      <div className="workspace-form">
        <label>
          Étape du parcours
          <select value={stage} onChange={(event) => setStage(Number(event.target.value))}>
            {participantJourney.slice(0, 11).map((item, index) => (
              <option value={index + 1} key={item.title}>{index + 1}. {item.title}</option>
            ))}
          </select>
        </label>
        <p>Enregistrez une validation uniquement après vérification des critères définis par les responsables.</p>
        <div className="workspace-actions">
          <button type="button" className="button button--primary" disabled={busy || candidate.stages.includes(stage)} onClick={() => {
            void run({ kind: 'stage-change', userId: candidate.userId, stage, validated: true })
          }}>Valider l’étape</button>
          <button type="button" className="text-link" disabled={busy || !candidate.stages.includes(stage)} onClick={() => {
            void run({ kind: 'stage-change', userId: candidate.userId, stage, validated: false })
          }}>Retirer la validation</button>
        </div>
      </div>
    </details>
  )
}

function Publications({ workspace, busy, run }: { workspace: Workspace; busy: boolean; run: RunCommand }) {
  const [kind, setKind] = useState<'announcement' | 'save' | 'sci-di'>('announcement')
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')

  const publish = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const command: WorkspaceCommand = kind === 'announcement'
      ? { kind: 'announcement-publish', title, body }
      : { kind: 'resource-publish', portal: kind, title, body }
    if (await run(command)) {
      setTitle('')
      setBody('')
    }
  }

  return (
    <details className="workspace-panel">
      <summary>Communication et ressources</summary>
      <p>Les annonces sont visibles par les membres connectés. Les ressources sont réservées aux personnes autorisées dans l’entité concernée.</p>
      <form className="workspace-form" onSubmit={(event) => { void publish(event) }}>
        <label>
          Publication
          <select value={kind} onChange={(event) => {
            const value = event.target.value
            if (value === 'announcement' || value === 'save' || value === 'sci-di') setKind(value)
          }}>
            <option value="announcement">Annonce aux membres</option>
            <option value="save">Ressource SAVE</option>
            <option value="sci-di">Ressource SCI-DI</option>
          </select>
        </label>
        <label>Titre<input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={160} required /></label>
        <label>Contenu<textarea value={body} onChange={(event) => setBody(event.target.value)} maxLength={1500} required /></label>
        <button className="button button--primary" disabled={busy}>Publier</button>
      </form>
      <div className="workspace-group">
        <strong>Publications actives</strong>
        {workspace.resources.length + workspace.announcements.length === 0 && <p>Aucune publication active.</p>}
        {workspace.resources.map((resource) => (
          <div className="workspace-row" key={resource.id}>
            <span>{resource.portal === 'save' ? 'SAVE' : 'SCI-DI'} · {resource.title}</span>
            <button type="button" className="text-link" disabled={busy} aria-label={`Retirer la ressource ${resource.title}`} onClick={() => {
              void run({ kind: 'resource-withdraw', resourceId: resource.id })
            }}>Retirer</button>
          </div>
        ))}
        {workspace.announcements.map((announcement) => (
          <div className="workspace-row" key={announcement.id}>
            <span>Annonce · {announcement.title}</span>
            <button type="button" className="text-link" disabled={busy} aria-label={`Retirer l’annonce ${announcement.title}`} onClick={() => {
              void run({ kind: 'announcement-withdraw', announcementId: announcement.id })
            }}>Retirer</button>
          </div>
        ))}
      </div>
    </details>
  )
}

export function WorkspaceAdministration({ workspace, busy, run }: { workspace: Workspace; busy: boolean; run: RunCommand }) {
  const canManageProgram = workspace.permissions.includes('programme')
  const canManageContent = workspace.permissions.includes('communication')
  if (!canManageProgram && !canManageContent) return null

  return (
    <section className="member-section workspace" aria-labelledby="workspace-admin-title">
      <h3 id="workspace-admin-title">Administration autorisée</h3>
      {canManageProgram && (
        <details className="workspace-panel">
          <summary>Candidatures, accès et parcours</summary>
          <p>Les décisions et validations sont prises par les responsables ; aucune étape n’est validée automatiquement.</p>
          {workspace.applications.length === 0 && <p>Aucune candidature déposée.</p>}
          {workspace.applications.map((candidate) => (
            <CandidateCard key={candidate.userId} candidate={candidate} busy={busy} run={run} />
          ))}
          <div className="workspace-group">
            <strong>Projets enregistrés</strong>
            {workspace.managedProjects.length === 0 && <p>Aucun projet enregistré.</p>}
            {workspace.managedProjects.map((project) => (
              <p key={project.id}>{project.title} · {project.firstName} {project.lastName} · {project.humanetId}</p>
            ))}
          </div>
        </details>
      )}
      {canManageContent && <Publications workspace={workspace} busy={busy} run={run} />}
    </section>
  )
}
