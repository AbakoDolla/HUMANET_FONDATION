import { useEffect, useState, type FormEvent } from 'react'

import { getLearningWorkspace, PortalError, updateLearningWorkspace } from '@/lib/portal-api'
import type { LearningCommand, LearningPortal, SaveWorkspace as LearningData } from '@/lib/workspace-schema'

type RunCommand = (command: LearningCommand) => Promise<boolean>
type Exercise = LearningData['exercises'][number]
type Submission = LearningData['submissions'][number]
type ManagedSubmission = LearningData['managedSubmissions'][number]
type LearningState =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; learning: LearningData }

const portalLabel = (portal: LearningPortal) => portal === 'save' ? 'SAVE' : 'SCI-DI'
const exerciseLabel = (exercise: Exercise, portal: LearningPortal) =>
  portal === 'sci-di' ? 'Exercice d’application'
    : exercise.exerciseType === 'exercice' ? 'Exercice pratique' : 'Test d’aptitudes'

function formatDate(value: string) {
  return new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
}

function Evaluations({ submission }: { submission: Submission }) {
  if (submission.evaluations.length === 0) return <p>En attente d’évaluation.</p>
  return (
    <div className="workspace-group">
      {submission.evaluations.map((evaluation) => (
        <div key={evaluation.id}>
          <strong>Appréciation du <time dateTime={evaluation.evaluatedAt}>{formatDate(evaluation.evaluatedAt)}</time></strong>
          <p className="workspace-text">{evaluation.feedback}</p>
        </div>
      ))}
    </div>
  )
}

function AnswerForm({ portal, exercise, busy, run }: {
  portal: LearningPortal; exercise: Exercise; busy: boolean; run: RunCommand
}) {
  const [answer, setAnswer] = useState('')

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const command: LearningCommand = portal === 'save'
      ? { kind: 'save-submission-create', exerciseId: exercise.id, answer }
      : { kind: 'sci-di-submission-create', exerciseId: exercise.id, answer }
    if (await run(command)) setAnswer('')
  }

  return (
    <form className="workspace-form" onSubmit={(event) => { void submit(event) }}>
      <label>Votre réponse<textarea value={answer} onChange={(event) => setAnswer(event.target.value)} maxLength={2000} required /></label>
      <button className="button button--primary" disabled={busy}>Déposer ma réponse</button>
    </form>
  )
}

function LearningExercises({ portal, learning, busy, run }: {
  portal: LearningPortal; learning: LearningData; busy: boolean; run: RunCommand
}) {
  const evaluated = learning.submissions.filter((submission) => submission.evaluations.length > 0).length
  const answeredExercises = new Set(learning.submissions.map((submission) => submission.exerciseId)).size
  return (
    <>
      <p>Chaque dépôt est conservé séparément. Une appréciation ne valide pas automatiquement une étape et n’accorde aucun financement.</p>
      {portal === 'sci-di' && <p>Exercices avec au moins une réponse : <strong>{answeredExercises}</strong></p>}
      <p>Réponses déposées : <strong>{learning.submissions.length}</strong> · Réponses évaluées : <strong>{evaluated}</strong></p>
      {learning.exercises.length === 0 && (
        <p>{portal === 'save' ? 'Aucun exercice ou test disponible pour le moment.' : 'Aucun exercice d’application disponible pour le moment.'}</p>
      )}
      {learning.exercises.map((exercise) => {
        const submissions = learning.submissions.filter((submission) => submission.exerciseId === exercise.id)
        return (
          <details className="workspace-panel" key={exercise.id}>
            <summary>{exerciseLabel(exercise, portal)} · {exercise.title}{exercise.withdrawnAt && ' · Retiré'}</summary>
            <p className="workspace-text">{exercise.instructions}</p>
            {exercise.withdrawnAt
              ? <p>Cet exercice a été retiré. Vos réponses et leurs appréciations restent consultables.</p>
              : <AnswerForm portal={portal} exercise={exercise} busy={busy} run={run} />}
            {submissions.length > 0 && (
              <div className="workspace-group">
                <strong>Mes réponses</strong>
                {submissions.map((submission) => (
                  <article className="workspace-publication" key={submission.id}>
                    <p>Déposée le <time dateTime={submission.submittedAt}>{formatDate(submission.submittedAt)}</time></p>
                    <p className="workspace-text">{submission.answer}</p>
                    <Evaluations submission={submission} />
                  </article>
                ))}
              </div>
            )}
          </details>
        )
      })}
    </>
  )
}

function EvaluationForm({ portal, submission, busy, run }: {
  portal: LearningPortal; submission: ManagedSubmission; busy: boolean; run: RunCommand
}) {
  const [feedback, setFeedback] = useState('')

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const command: LearningCommand = portal === 'save'
      ? { kind: 'save-evaluation-create', submissionId: submission.id, feedback }
      : { kind: 'sci-di-evaluation-create', submissionId: submission.id, feedback }
    if (await run(command)) setFeedback('')
  }

  return (
    <form className="workspace-form" onSubmit={(event) => { void submit(event) }}>
      <label>Appréciation<textarea value={feedback} onChange={(event) => setFeedback(event.target.value)} maxLength={1500} required /></label>
      <button className="button button--primary" disabled={busy}>Enregistrer l’appréciation</button>
    </form>
  )
}

function LearningManagement({ portal, learning, busy, run }: {
  portal: LearningPortal; learning: LearningData; busy: boolean; run: RunCommand
}) {
  const [exerciseType, setExerciseType] = useState<'exercice' | 'test'>('exercice')
  const [title, setTitle] = useState('')
  const [instructions, setInstructions] = useState('')

  const publish = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const command: LearningCommand = portal === 'save'
      ? { kind: 'save-exercise-publish', exerciseType, title, instructions }
      : { kind: 'sci-di-exercise-publish', title, instructions }
    if (await run(command)) {
      setTitle('')
      setInstructions('')
    }
  }

  return (
    <details className="workspace-panel">
      <summary>Gestion {portalLabel(portal)} · responsables du programme</summary>
      <p>Publiez des consignes et enregistrez une appréciation pour chaque réponse. Les décisions de parcours restent distinctes.</p>
      <form className="workspace-form" onSubmit={(event) => { void publish(event) }}>
        {portal === 'save' && (
          <label>
            Type
            <select value={exerciseType} onChange={(event) => {
              if (event.target.value === 'exercice' || event.target.value === 'test') setExerciseType(event.target.value)
            }}>
              <option value="exercice">Exercice pratique</option>
              <option value="test">Test d’aptitudes</option>
            </select>
          </label>
        )}
        <label>Titre<input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={160} required /></label>
        <label>Consignes<textarea value={instructions} onChange={(event) => setInstructions(event.target.value)} maxLength={1500} required /></label>
        <button className="button button--primary" disabled={busy}>Publier dans {portalLabel(portal)}</button>
      </form>
      <div className="workspace-group">
        <strong>Exercices et réponses</strong>
        {learning.managedExercises.length === 0 && (
          <p>{portal === 'save' ? 'Aucun exercice ou test publié.' : 'Aucun exercice d’application publié.'}</p>
        )}
        {learning.managedExercises.map((exercise) => {
          const submissions = learning.managedSubmissions.filter((submission) => submission.exerciseId === exercise.id)
          return (
            <details className="workspace-card" key={exercise.id}>
              <summary>{exerciseLabel(exercise, portal)} · {exercise.title}{exercise.withdrawnAt ? ' · Retiré' : ' · Publié'}</summary>
              <p className="workspace-text">{exercise.instructions}</p>
              {!exercise.withdrawnAt && (
                <button type="button" className="text-link" disabled={busy} aria-label={`Retirer ${exercise.title}`} onClick={() => {
                  const command: LearningCommand = portal === 'save'
                    ? { kind: 'save-exercise-withdraw', exerciseId: exercise.id }
                    : { kind: 'sci-di-exercise-withdraw', exerciseId: exercise.id }
                  void run(command)
                }}>Retirer cet exercice</button>
              )}
              {submissions.length === 0 && <p>Aucune réponse déposée.</p>}
              {submissions.map((submission) => (
                <details className="workspace-card" key={submission.id}>
                  <summary>{submission.firstName} {submission.lastName} · {submission.humanetId} · {formatDate(submission.submittedAt)}</summary>
                  <p className="workspace-text">{submission.answer}</p>
                  <Evaluations submission={submission} />
                  <EvaluationForm portal={portal} submission={submission} busy={busy} run={run} />
                </details>
              ))}
            </details>
          )
        })}
      </div>
    </details>
  )
}

export function LearningWorkspace({ portal, canLearn, canManage }: {
  portal: LearningPortal; canLearn: boolean; canManage: boolean
}) {
  const [state, setState] = useState<LearningState>({ kind: 'loading' })
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    if (!canLearn && !canManage) return
    let active = true
    getLearningWorkspace(portal)
      .then((learning) => { if (active) setState({ kind: 'ready', learning }) })
      .catch((failure: unknown) => {
        if (active) setState({
          kind: 'error',
          message: failure instanceof PortalError ? failure.message : `Votre espace ${portalLabel(portal)} est momentanément indisponible.`,
        })
      })
    return () => { active = false }
  }, [portal, canLearn, canManage])

  const run: RunCommand = async (command) => {
    if (busy) return false
    setBusy(true)
    setMessage('')
    setError('')
    try {
      await updateLearningWorkspace(command)
    } catch (failure) {
      setError(failure instanceof PortalError ? failure.message : 'La modification n’a pas pu être enregistrée.')
      setBusy(false)
      return false
    }
    try {
      setState({ kind: 'ready', learning: await getLearningWorkspace(portal) })
      setMessage('La modification a été enregistrée.')
    } catch {
      setState({ kind: 'error', message: 'La modification a été enregistrée, mais les informations n’ont pas pu être actualisées. Rechargez la page.' })
    } finally {
      setBusy(false)
    }
    return true
  }

  return (
    <section className="member-section workspace" aria-labelledby={`${portal}-workspace-title`}>
      <h3 id={`${portal}-workspace-title`}>Exercices et évaluations · {portalLabel(portal)}</h3>
      {!canLearn && <p>Un responsable doit vous attribuer l’accès {portalLabel(portal)} pour déposer et suivre vos réponses.</p>}
      {(canLearn || canManage) && state.kind === 'loading' && <p role="status">Chargement de l’espace {portalLabel(portal)}…</p>}
      {(canLearn || canManage) && state.kind === 'error' && (
        <div className="portal-alert" role="alert">{state.message} <button type="button" className="text-link" onClick={() => window.location.reload()}>Réessayer</button></div>
      )}
      {(canLearn || canManage) && state.kind === 'ready' && (
        <>
          {error && <div className="portal-alert" role="alert">{error}</div>}
          {message && <div className="portal-feedback" role="status">{message}</div>}
          {canLearn && <LearningExercises portal={portal} learning={state.learning} busy={busy} run={run} />}
          {canManage && <LearningManagement portal={portal} learning={state.learning} busy={busy} run={run} />}
        </>
      )}
    </section>
  )
}
