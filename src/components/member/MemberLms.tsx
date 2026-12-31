import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowLeft,
  Award,
  BookOpen,
  CheckCircle2,
  Circle,
  Clock,
  Download,
  FileText,
  Lock,
  PlayCircle,
  RotateCcw,
  UserRound,
} from 'lucide-react'

import { MarkdownView, formatDuration, type MarkdownAsset } from '@/components/lms/MarkdownView'
import { lmsLevelLabels, type LmsMemberCourse, type LmsMemberSnapshot, type LmsQuizResult } from '@/lib/lms-schema'
import type { Member } from '@/lib/member-schema'
import { getLmsMember, PortalError, updateLmsMember } from '@/lib/portal-api'

type State =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; snapshot: LmsMemberSnapshot }

function coverStyle(course: LmsMemberCourse) {
  return course.cover ? { backgroundImage: `url(${course.cover.url})` } : undefined
}

export function MemberLms({ member }: { member: Member }) {
  const [state, setState] = useState<State>({ kind: 'loading' })
  const [selectedCourseId, setSelectedCourseId] = useState<string | null>(null)
  const [selectedLessonId, setSelectedLessonId] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [answers, setAnswers] = useState<Record<string, number>>({})
  const [quizResult, setQuizResult] = useState<LmsQuizResult | null>(null)
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const lastSavedRef = useRef(0)

  const load = async (quiet = false) => {
    if (!quiet) setState({ kind: 'loading' })
    try {
      const snapshot = await getLmsMember()
      setState({ kind: 'ready', snapshot })
      return snapshot
    } catch (failure) {
      if (!quiet) {
        setState({
          kind: 'error',
          message: failure instanceof PortalError ? failure.message : 'Vos formations sont momentanément indisponibles.',
        })
      }
      return null
    }
  }

  useEffect(() => {
    let active = true
    getLmsMember()
      .then((snapshot) => { if (active) setState({ kind: 'ready', snapshot }) })
      .catch((failure: unknown) => {
        if (active) {
          setState({
            kind: 'error',
            message: failure instanceof PortalError ? failure.message : 'Vos formations sont momentanément indisponibles.',
          })
        }
      })
    return () => { active = false }
  }, [])

  const snapshot = state.kind === 'ready' ? state.snapshot : null
  const selectedCourse = useMemo(
    () => snapshot?.courses.find((course) => course.id === selectedCourseId) ?? null,
    [snapshot, selectedCourseId],
  )
  const allLessons = useMemo(
    () => selectedCourse?.modules.flatMap((module) => module.lessons) ?? [],
    [selectedCourse],
  )
  const selectedLesson = allLessons.find((lesson) => lesson.id === selectedLessonId) ?? null

  useEffect(() => {
    if (!selectedCourse || selectedLessonId) return
    const first = selectedCourse.modules.flatMap((module) => module.lessons)[0]
    if (first) setSelectedLessonId(first.id)
  }, [selectedCourse, selectedLessonId])

  const openCourse = async (course: LmsMemberCourse) => {
    setError('')
    setMessage('')
    setQuizResult(null)
    setAnswers({})
    setSelectedCourseId(course.id)
    const first = course.modules.flatMap((module) => module.lessons)[0] ?? null
    setSelectedLessonId(first?.id ?? null)
    if (!course.enrolled) {
      try {
        await updateLmsMember({ kind: 'lms-enroll', courseId: course.id })
        await load(true)
      } catch (failure) {
        setError(failure instanceof PortalError ? failure.message : 'L’inscription à la formation a échoué.')
      }
    }
  }

  const refresh = async () => {
    const next = await load(true)
    return next
  }

  const saveProgress = async (courseId: string, lessonId: string, positionSeconds: number, completed: boolean) => {
    try {
      await updateLmsMember({ kind: 'lms-lesson-progress', courseId, lessonId, positionSeconds, completed })
      await refresh()
      if (completed) setMessage('Leçon marquée comme terminée.')
    } catch (failure) {
      setError(failure instanceof PortalError ? failure.message : 'La progression n’a pas pu être enregistrée.')
    }
  }

  const submitQuiz = async (course: LmsMemberCourse) => {
    setError('')
    setMessage('')
    if (Object.keys(answers).length !== course.quiz.questions.length) {
      setError('Répondez à toutes les questions avant de valider.')
      return
    }
    setBusy(true)
    try {
      const result = await updateLmsMember({
        kind: 'lms-quiz-submit',
        courseId: course.id,
        answers: course.quiz.questions.map((question) => ({
          questionId: question.id,
          selectedIndex: answers[question.id] ?? -1,
        })),
      })
      setQuizResult(result)
      await refresh()
    } catch (failure) {
      setError(failure instanceof PortalError ? failure.message : 'L’évaluation n’a pas pu être enregistrée.')
    } finally {
      setBusy(false)
    }
  }

  if (state.kind === 'loading') {
    return <div className="m-card m-state lms-member" role="status">Chargement de vos formations…</div>
  }
  if (state.kind === 'error') {
    return (
      <div className="m-card m-state lms-member" role="alert">
        <h2>Formations indisponibles</h2>
        <p>{state.message}</p>
        <button className="button button--primary" type="button" onClick={() => { void load() }}>Réessayer</button>
      </div>
    )
  }

  if (!selectedCourse) {
    return (
      <section className="lms-member" aria-labelledby="lms-catalog-title">
        <div className="lms-member__head">
          <div>
            <span className="m-eyebrow">Centre de formation HUMANET</span>
            <h2 id="lms-catalog-title">Parcours de formation</h2>
            <p>Retrouvez les formations publiées auxquelles votre compte a accès.</p>
          </div>
        </div>
        {snapshot && snapshot.courses.length === 0 ? (
          <div className="m-card m-state">
            <BookOpen size={26} aria-hidden="true" />
            <h3>Aucune formation publiée</h3>
            <p>Les formations publiées par l’administration apparaîtront ici.</p>
          </div>
        ) : (
          <div className="lms-course-grid">
            {snapshot?.courses.map((course) => (
              <article key={course.id} className="m-card lms-course-card">
                <button type="button" className="lms-course-card__cover" style={coverStyle(course)} onClick={() => { void openCourse(course) }} aria-label={`Ouvrir la formation ${course.title}`}>
                  {!course.cover && <BookOpen size={30} aria-hidden="true" />}
                </button>
                <div className="lms-course-card__body">
                  <div className="lms-tags">
                    <span className="m-tag">{lmsLevelLabels[course.level]}</span>
                    {course.category && <span className="m-tag m-tag--muted">{course.category}</span>}
                    {course.completedAt && <span className="m-tag lms-tag--done"><CheckCircle2 size={12} aria-hidden="true" /> Terminée</span>}
                  </div>
                  <h3>{course.title}</h3>
                  <p>{course.description || 'Description à venir.'}</p>
                  <div className="lms-meta">
                    <span><Clock size={14} aria-hidden="true" /> {course.estimatedMinutes > 0 ? `${course.estimatedMinutes} min` : 'Durée non définie'}</span>
                    <span><BookOpen size={14} aria-hidden="true" /> {course.totalModules} module{course.totalModules > 1 ? 's' : ''} · {course.totalLessons} leçon{course.totalLessons > 1 ? 's' : ''}</span>
                    {course.instructor && <span><UserRound size={14} aria-hidden="true" /> {course.instructor}</span>}
                  </div>
                  {course.enrolled && (
                    <div className="lms-progress-row">
                      <div className="lms-progress" aria-hidden="true"><span style={{ width: `${course.progressPercent}%` }} /></div>
                      <small>{course.progressPercent}% · {course.completedLessons}/{course.totalLessons} leçons</small>
                    </div>
                  )}
                  <button className="button button--primary" type="button" onClick={() => { void openCourse(course) }}>
                    {course.enrolled ? 'Reprendre la formation' : 'Ouvrir la formation'} <PlayCircle size={16} aria-hidden="true" />
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    )
  }

  const images: MarkdownAsset[] = [
    ...(selectedCourse.cover ? [selectedCourse.cover] : []),
    ...selectedCourse.images,
    ...allLessons.flatMap((lesson) => lesson.asset?.kind === 'image' ? [lesson.asset] : []),
  ]
  const prerequisite = selectedLesson?.prerequisiteLessonId
    ? allLessons.find((lesson) => lesson.id === selectedLesson.prerequisiteLessonId) ?? null
    : null
  const locked = Boolean(prerequisite && !prerequisite.completed)
  const modulesDone = selectedCourse.modules.filter((module) => module.completed).length
  const attemptsLeft = Math.max(0, selectedCourse.quiz.maxAttempts - selectedCourse.quiz.attemptsUsed)

  const selectLesson = (lessonId: string) => {
    const lesson = allLessons.find((item) => item.id === lessonId)
    if (!lesson) return
    const needed = lesson.prerequisiteLessonId ? allLessons.find((item) => item.id === lesson.prerequisiteLessonId) : null
    if (needed && !needed.completed) {
      setError(`Terminez d’abord la leçon « ${needed.title} » pour ouvrir celle-ci.`)
      return
    }
    setError('')
    setSelectedLessonId(lesson.id)
    setMessage('')
    lastSavedRef.current = 0
  }

  return (
    <section className="lms-member lms-member--course" aria-labelledby="lms-course-title">
      <button type="button" className="lms-back" onClick={() => { setSelectedCourseId(null); setSelectedLessonId(null); setError(''); setMessage(''); }}>
        <ArrowLeft size={16} aria-hidden="true" /> Toutes les formations
      </button>

      {error && <div className="portal-alert" role="alert">{error}</div>}
      {message && <div className="portal-feedback" role="status">{message}</div>}

      <header className="m-card lms-course-hero">
        <div className="lms-course-hero__cover" style={coverStyle(selectedCourse)}>
          {!selectedCourse.cover && <BookOpen size={34} aria-hidden="true" />}
        </div>
        <div className="lms-course-hero__copy">
          <span className="m-eyebrow">{selectedCourse.category || 'Formation HUMANET'}</span>
          <h2 id="lms-course-title">{selectedCourse.title}</h2>
          <p>{selectedCourse.description}</p>
          <div className="lms-meta">
            <span>{lmsLevelLabels[selectedCourse.level]}</span>
            {selectedCourse.instructor && <span><UserRound size={14} aria-hidden="true" /> {selectedCourse.instructor}</span>}
            <span><Clock size={14} aria-hidden="true" /> {selectedCourse.estimatedMinutes > 0 ? `${selectedCourse.estimatedMinutes} min` : 'Durée non définie'}</span>
          </div>
          <div className="lms-progress-row">
            <div className="lms-progress" aria-hidden="true"><span style={{ width: `${selectedCourse.progressPercent}%` }} /></div>
            <strong>{selectedCourse.progressPercent}%</strong>
          </div>
          <small>Modules terminés : {modulesDone}/{selectedCourse.totalModules} · Leçons terminées : {selectedCourse.completedLessons}/{selectedCourse.totalLessons}</small>
          {selectedCourse.completedAt && (
            <p className="lms-complete-note"><CheckCircle2 size={16} aria-hidden="true" /> Formation terminée. Vous pouvez revoir les leçons à tout moment.</p>
          )}
        </div>
      </header>

      {selectedCourse.objectives && (
        <div className="m-card lms-objectives">
          <h3>Objectifs pédagogiques</h3>
          <p className="lms-preline">{selectedCourse.objectives}</p>
        </div>
      )}

      <div className="lms-layout">
        <aside className="m-card lms-program" aria-label="Programme de la formation">
          <h3>Programme</h3>
          {selectedCourse.modules.length === 0 && <p className="m-empty">Aucun module publié pour le moment.</p>}
          {selectedCourse.modules.map((module, moduleIndex) => (
            <div key={module.id} className="lms-module">
              <div className="lms-module__head">
                <strong>{moduleIndex + 1}. {module.title}</strong>
                {module.completed ? <CheckCircle2 size={16} aria-label="Module terminé" /> : <span className="lms-module__count">{module.lessons.filter((lesson) => lesson.completed).length}/{module.lessons.length}</span>}
              </div>
              {module.description && <small>{module.description}</small>}
              <ul className="lms-lesson-list">
                {module.lessons.map((lesson) => {
                  const needed = lesson.prerequisiteLessonId ? allLessons.find((item) => item.id === lesson.prerequisiteLessonId) : null
                  const lessonLocked = Boolean(needed && !needed.completed)
                  const active = lesson.id === selectedLessonId
                  return (
                    <li key={lesson.id}>
                      <button
                        type="button"
                        className={`lms-lesson-link${active ? ' is-active' : ''}${lesson.completed ? ' is-done' : ''}`}
                        onClick={() => selectLesson(lesson.id)}
                        aria-current={active ? 'true' : undefined}
                      >
                        {lesson.completed ? <CheckCircle2 size={15} aria-hidden="true" /> : lessonLocked ? <Lock size={14} aria-hidden="true" /> : <Circle size={14} aria-hidden="true" />}
                        <span>
                          <strong>{lesson.title}</strong>
                          <small>{lesson.kind === 'video' ? 'Vidéo' : lesson.kind === 'pdf' ? 'Document PDF' : 'Texte'} {lesson.kind === 'video' && lesson.durationSeconds > 0 ? `· ${formatDuration(lesson.durationSeconds)}` : ''}</small>
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            </div>
          ))}
        </aside>

        <div className="lms-main">
          {selectedLesson ? (
            <article className="m-card lms-lesson" key={selectedLesson.id}>
              <header className="lms-lesson__head">
                <div>
                  <span className="m-eyebrow">{selectedLesson.kind === 'video' ? 'Leçon vidéo' : selectedLesson.kind === 'pdf' ? 'Document PDF' : 'Leçon texte'}</span>
                  <h3>{selectedLesson.title}</h3>
                  {selectedLesson.description && <p>{selectedLesson.description}</p>}
                </div>
                {selectedLesson.completed && <span className="m-tag lms-tag--done"><CheckCircle2 size={13} aria-hidden="true" /> Terminée</span>}
              </header>

              {locked && prerequisite ? (
                <div className="lms-locked" role="status">
                  <Lock size={20} aria-hidden="true" />
                  <p>Cette leçon est verrouillée. Terminez d’abord « {prerequisite.title} ».</p>
                </div>
              ) : selectedLesson.kind === 'video' ? (
                selectedLesson.asset ? (
                  <>
                    <video
                      ref={videoRef}
                      key={`${selectedLesson.id}-${selectedLesson.asset.id}`}
                      className="lms-video"
                      controls
                      preload="metadata"
                      playsInline
                      src={selectedLesson.asset.url}
                      onLoadedMetadata={() => {
                        const video = videoRef.current
                        if (!video) return
                        const saved = selectedLesson.positionSeconds
                        if (saved >= 3 && Number.isFinite(video.duration) && saved < video.duration - 2) video.currentTime = saved
                      }}
                      onTimeUpdate={() => {
                        const video = videoRef.current
                        if (!video) return
                        const current = Math.floor(video.currentTime)
                        if (current - lastSavedRef.current >= 15) {
                          lastSavedRef.current = current
                          void saveProgress(selectedCourse.id, selectedLesson.id, current, false)
                        }
                      }}
                      onPause={() => {
                        const video = videoRef.current
                        if (video && !video.ended) void saveProgress(selectedCourse.id, selectedLesson.id, Math.floor(video.currentTime), false)
                      }}
                      onEnded={() => {
                        void saveProgress(selectedCourse.id, selectedLesson.id, Math.floor(videoRef.current?.duration ?? selectedLesson.durationSeconds), true)
                      }}
                    />
                    <div className="lms-lesson__actions">
                      <small>Votre position de lecture est enregistrée automatiquement.</small>
                      <button className="button button--light" type="button" onClick={() => {
                        const seconds = Math.floor(videoRef.current?.currentTime ?? selectedLesson.positionSeconds)
                        void saveProgress(selectedCourse.id, selectedLesson.id, seconds, true)
                      }}>
                        <CheckCircle2 size={16} aria-hidden="true" /> Marquer comme terminée
                      </button>
                    </div>
                  </>
                ) : (
                  <p className="lms-unavailable">La vidéo de cette leçon n’est pas disponible.</p>
                )
              ) : selectedLesson.kind === 'pdf' ? (
                selectedLesson.asset ? (
                  <>
                    <div className="lms-pdf-viewer">
                      <iframe title={`Document PDF : ${selectedLesson.title}`} src={`${selectedLesson.asset.url}#view=FitH`} />
                    </div>
                    <div className="lms-lesson__actions">
                      <a className="button button--light" href={`${selectedLesson.asset.url}&download=1`} target="_blank" rel="noopener noreferrer">
                        <Download size={16} aria-hidden="true" /> Télécharger le PDF
                      </a>
                      <button className="button button--primary" type="button" disabled={selectedLesson.completed} onClick={() => {
                        void saveProgress(selectedCourse.id, selectedLesson.id, selectedLesson.positionSeconds, true)
                      }}>
                        <CheckCircle2 size={16} aria-hidden="true" /> {selectedLesson.completed ? 'Leçon terminée' : 'Marquer comme terminée'}
                      </button>
                    </div>
                  </>
                ) : (
                  <p className="lms-unavailable">Le document PDF de cette leçon n’est pas disponible.</p>
                )
              ) : (
                <>
                  <MarkdownView content={selectedLesson.contentMd} images={images} />
                  <div className="lms-lesson__actions">
                    <button className="button button--primary" type="button" disabled={selectedLesson.completed} onClick={() => {
                      void saveProgress(selectedCourse.id, selectedLesson.id, selectedLesson.positionSeconds, true)
                    }}>
                      <CheckCircle2 size={16} aria-hidden="true" /> {selectedLesson.completed ? 'Leçon terminée' : 'Marquer comme terminée'}
                    </button>
                  </div>
                </>
              )}
            </article>
          ) : (
            <div className="m-card m-state">
              <FileText size={24} aria-hidden="true" />
              <p>Sélectionnez une leçon dans le programme pour commencer.</p>
            </div>
          )}

          {selectedCourse.quiz.enabled && (
            <section className="m-card lms-quiz" aria-labelledby="lms-quiz-title">
              <div className="lms-quiz__head">
                <div>
                  <span className="m-eyebrow">Évaluation finale</span>
                  <h3 id="lms-quiz-title">Quiz de la formation</h3>
                  <p>Seuil de réussite : {selectedCourse.quiz.passScore}%. Tentatives : {selectedCourse.quiz.attemptsUsed}/{selectedCourse.quiz.maxAttempts}.</p>
                </div>
                {selectedCourse.quiz.passed && <span className="m-tag lms-tag--done"><Award size={13} aria-hidden="true" /> Réussie</span>}
              </div>

              {selectedCourse.quiz.questions.length === 0 ? (
                <p className="m-empty">Aucune question n’est encore publiée pour cette évaluation.</p>
              ) : selectedCourse.quiz.passed || (quizResult?.passed) ? (
                <div className="portal-feedback" role="status">
                  Félicitations, vous avez réussi l’évaluation{selectedCourse.quiz.bestScore !== null ? ` avec un score de ${selectedCourse.quiz.bestScore}%` : ''}.
                </div>
              ) : attemptsLeft <= 0 ? (
                <div className="portal-alert" role="alert">
                  Vous avez utilisé toutes vos tentatives. Score actuel : {selectedCourse.quiz.bestScore ?? 0}%. Contactez la fondation pour toute demande.
                </div>
              ) : (
                <>
                  {quizResult && !quizResult.passed && (
                    <div className="portal-alert" role="alert">
                      Score : {quizResult.score}% · Seuil : {quizResult.passScore}%. Il vous reste {Math.max(0, selectedCourse.quiz.maxAttempts - selectedCourse.quiz.attemptsUsed)} tentative(s).
                    </div>
                  )}
                  <form className="lms-quiz__form" onSubmit={(event) => { event.preventDefault(); void submitQuiz(selectedCourse) }}>
                    {selectedCourse.quiz.questions.map((question, questionIndex) => (
                      <fieldset key={question.id} className="lms-question">
                        <legend>{questionIndex + 1}. {question.prompt}</legend>
                        {question.options.map((option, optionIndex) => (
                          <label key={optionIndex} className={`lms-option${answers[question.id] === optionIndex ? ' is-selected' : ''}`}>
                            <input
                              type="radio"
                              name={question.id}
                              checked={answers[question.id] === optionIndex}
                              onChange={() => setAnswers((current) => ({ ...current, [question.id]: optionIndex }))}
                            />
                            <span>{option}</span>
                          </label>
                        ))}
                      </fieldset>
                    ))}
                    <div className="lms-quiz__actions">
                      <button className="button button--primary" type="submit" disabled={busy}>{busy ? 'Évaluation…' : 'Valider mes réponses'}</button>
                      <button className="button button--light" type="button" onClick={() => { setAnswers({}); setQuizResult(null); setError(''); }}>
                        <RotateCcw size={15} aria-hidden="true" /> Effacer
                      </button>
                    </div>
                  </form>
                </>
              )}

              {selectedCourse.certificate && (
                <div className="lms-certificate">
                  <span className="lms-certificate__icon"><Award size={30} aria-hidden="true" /></span>
                  <div>
                    <span className="m-eyebrow">Certificat de réussite</span>
                    <h4>{selectedCourse.title}</h4>
                    <p>Décerné à {member.profile.firstName} {member.profile.lastName} · {member.profile.humanetId}</p>
                    <p className="lms-certificate__code">Code de vérification : <strong>{selectedCourse.certificate.code}</strong></p>
                    <small>Délivré le {new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long' }).format(new Date(selectedCourse.certificate.issuedAt))}</small>
                  </div>
                </div>
              )}
            </section>
          )}
        </div>
      </div>
    </section>
  )
}
