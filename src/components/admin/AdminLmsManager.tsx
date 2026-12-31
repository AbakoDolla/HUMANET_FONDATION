import { useEffect, useMemo, useRef, useState, type ChangeEvent, type DragEvent } from 'react'
import {
  Archive,
  ArrowDown,
  ArrowUp,
  BookOpen,
  CheckCircle2,
  Copy,
  FileText,
  FolderOpen,
  Image as ImageIcon,
  Info,
  Layers,
  Library,
  ListChecks,
  Lock,
  Pencil,
  Plus,
  Save,
  Search,
  Send,
  Trash2,
  Upload,
  Video,
  X,
} from 'lucide-react'

import { AdminFormationsView } from '@/components/admin/AdminOperations'
import {
  AdminCard,
  AdminEmpty,
  AdminModal,
  ConfirmDialog,
  StatusPill,
  formatDateTimeSafe,
} from '@/components/admin/admin-ui'
import type { RunAdminCommand } from '@/components/admin/types'
import { MarkdownToolbar, MarkdownView, formatDuration, formatFileSize, type MarkdownAsset } from '@/components/lms/MarkdownView'
import type { AdminSnapshot } from '@/lib/admin-schema'
import {
  lmsAccessLabels,
  lmsLevelLabels,
  lmsStatusLabels,
  type LmsAdminCommand,
  type LmsAdminCourse,
  type LmsAdminModule,
  type LmsAdminSnapshot,
  type LmsAsset,
  type LmsQuestion,
} from '@/lib/lms-schema'
import { PortalError, uploadLmsAsset } from '@/lib/portal-api'

type RunLms = (command: LmsAdminCommand) => Promise<boolean>
type LmsTab = 'catalogue' | 'bibliotheque' | 'statistiques'

export function AdminFormationsWorkspace({
  snapshot, run, busy, lms, lmsLoading, lmsError, runLms, lmsCommandError, onLmsRetry,
}: {
  snapshot: AdminSnapshot
  run: RunAdminCommand
  busy: boolean
  lms: LmsAdminSnapshot | null
  lmsLoading: boolean
  lmsError: string
  runLms: RunLms
  lmsCommandError?: string
  onLmsRetry: () => void
}) {
  const [tab, setTab] = useState<'lms' | 'legacy'>('lms')
  return (
    <div className="lms-admin-wrap">
      <div className="ad-tabbar" role="tablist" aria-label="Gestion des formations">
        <button type="button" role="tab" aria-selected={tab === 'lms'} className={`ad-tab${tab === 'lms' ? ' is-active' : ''}`} onClick={() => setTab('lms')}>
          <BookOpen size={15} aria-hidden="true" /> Formations et leçons
        </button>
        <button type="button" role="tab" aria-selected={tab === 'legacy'} className={`ad-tab${tab === 'legacy' ? ' is-active' : ''}`} onClick={() => setTab('legacy')}>
          <Send size={15} aria-hidden="true" /> Ressources, exercices et annonces
        </button>
      </div>
      {tab === 'lms' ? (
        <AdminLmsManagerView
          snapshot={lms}
          loading={lmsLoading}
          error={lmsError}
          commandError={lmsCommandError}
          busy={busy}
          run={runLms}
          onRetry={onLmsRetry}
        />
      ) : (
        <AdminFormationsView snapshot={snapshot} run={run} busy={busy} />
      )}
    </div>
  )
}

function readVideoDuration(file: File): Promise<number> {
  return new Promise((resolvePromise) => {
    const url = URL.createObjectURL(file)
    const video = document.createElement('video')
    video.preload = 'metadata'
    video.onloadedmetadata = () => {
      const duration = Number.isFinite(video.duration) ? Math.round(video.duration) : 0
      URL.revokeObjectURL(url)
      resolvePromise(duration)
    }
    video.onerror = () => {
      URL.revokeObjectURL(url)
      resolvePromise(0)
    }
    video.src = url
  })
}

function AssetUploader({
  kind, value, onChange, onUploaded, label,
}: {
  kind: 'video' | 'pdf' | 'image'
  value: LmsAsset | null
  onChange: (asset: LmsAsset | null) => void
  onUploaded?: () => void
  label?: string
}) {
  const inputRef = useRef<HTMLInputElement | null>(null)
  const controllerRef = useRef<AbortController | null>(null)
  const [uploading, setUploading] = useState(false)
  const [progress, setProgress] = useState(0)
  const [pending, setPending] = useState<{ name: string; size: number } | null>(null)
  const [error, setError] = useState('')
  const accept = kind === 'video' ? 'video/mp4,video/webm,.mp4,.webm' : kind === 'pdf' ? 'application/pdf,.pdf' : 'image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp'

  useEffect(() => () => controllerRef.current?.abort(), [])

  const startUpload = async (file: File) => {
    setError('')
    if (uploading) return
    if (kind === 'video' && !['video/mp4', 'video/webm'].includes(file.type)) {
      setError('Formats vidéo acceptés : MP4 et WebM. Le MOV n’est pas pris en charge sans conversion serveur.')
      return
    }
    if (kind === 'pdf' && file.type !== 'application/pdf') {
      setError('Le fichier sélectionné n’est pas un PDF.')
      return
    }
    if (kind === 'image' && !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Formats image acceptés : JPEG, PNG et WebP.')
      return
    }
    setPending({ name: file.name, size: file.size })
    setUploading(true)
    setProgress(0)
    const controller = new AbortController()
    controllerRef.current = controller
    try {
      const durationSeconds = kind === 'video' ? await readVideoDuration(file) : 0
      const asset = await uploadLmsAsset({
        file, kind, durationSeconds, signal: controller.signal,
        onProgress: (percent) => setProgress(percent),
      })
      onChange(asset)
      onUploaded?.()
      setPending(null)
    } catch (failure) {
      if (failure instanceof PortalError && failure.message === 'Envoi annulé.') setError('Envoi annulé.')
      else setError(failure instanceof PortalError ? failure.message : 'L’envoi du fichier a échoué.')
    } finally {
      setUploading(false)
      controllerRef.current = null
      if (inputRef.current) inputRef.current.value = ''
    }
  }

  const onFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (file) void startUpload(file)
  }

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    const file = event.dataTransfer.files?.[0]
    if (file) void startUpload(file)
  }

  return (
    <div className="lms-uploader">
      {label && <span className="lms-uploader__label">{label}</span>}
      {value && (
        <div className="lms-uploader__current">
          {value.kind === 'video' && <video controls preload="metadata" src={value.url} className="lms-uploader__video" />}
          {value.kind === 'pdf' && (
            <a className="ad-btn ad-btn--ghost ad-btn--small" href={value.url} target="_blank" rel="noopener noreferrer">
              <FileText size={14} aria-hidden="true" /> Ouvrir le PDF
            </a>
          )}
          {value.kind === 'image' && <img src={value.url} alt="" className="lms-uploader__image" />}
          <div className="lms-uploader__meta">
            <strong>{value.originalName}</strong>
            <small>{formatFileSize(value.sizeBytes)}{value.durationSeconds ? ` · ${formatDuration(value.durationSeconds)}` : ''}</small>
          </div>
          <button type="button" className="ad-btn ad-btn--danger ad-btn--small" onClick={() => onChange(null)} disabled={uploading}>
            <Trash2 size={13} aria-hidden="true" /> Supprimer
          </button>
        </div>
      )}
      {!value && !uploading && (
        <div
          className="lms-dropzone"
          onDragOver={(event) => event.preventDefault()}
          onDrop={onDrop}
        >
          <Upload size={20} aria-hidden="true" />
          <p>
            Glissez-déposez un fichier ici ou{' '}
            <button type="button" className="ad-link" onClick={() => inputRef.current?.click()}>
              {value ? 'remplacer' : 'choisir un fichier'}
            </button>
          </p>
          <small>
            {kind === 'video' ? 'MP4 ou WebM, 512 Mo maximum.' : kind === 'pdf' ? 'PDF, 30 Mo maximum.' : 'JPEG, PNG ou WebP, 5 Mo maximum.'}
          </small>
        </div>
      )}
      {value && !uploading && (
        <div className="ad-actions">
          <button type="button" className="ad-btn ad-btn--ghost ad-btn--small" onClick={() => inputRef.current?.click()}>
            <Upload size={13} aria-hidden="true" /> Remplacer le fichier
          </button>
        </div>
      )}
      {uploading && (
        <div className="lms-upload-progress" role="status">
          <div className="lms-upload-progress__head">
            <strong>{pending?.name}</strong>
            <span>{pending ? formatFileSize(pending.size) : ''} · {progress}%</span>
          </div>
          <div className="lms-progress lms-progress--admin" aria-hidden="true"><span style={{ width: `${progress}%` }} /></div>
          <button type="button" className="ad-btn ad-btn--danger ad-btn--small" onClick={() => controllerRef.current?.abort()}>
            Annuler l’envoi
          </button>
        </div>
      )}
      <input ref={inputRef} type="file" accept={accept} onChange={onFileChange} hidden />
      {error && <p className="ad-error" role="alert">{error}</p>}
    </div>
  )
}

type CourseFormState = {
  courseId: string | null
  title: string
  description: string
  objectives: string
  category: string
  level: LmsAdminCourse['level']
  estimatedMinutes: number
  instructor: string
  accessMode: LmsAdminCourse['accessMode']
  memberIds: string[]
  cover: LmsAsset | null
  quizEnabled: boolean
  quizPassScore: number
  quizMaxAttempts: number
}

type ModuleFormState = {
  courseId: string
  moduleId: string | null
  title: string
  description: string
  published: boolean
}

type LessonFormState = {
  moduleId: string
  lessonId: string | null
  title: string
  description: string
  kind: LmsAdminCourse['modules'][number]['lessons'][number]['kind']
  contentMd: string
  asset: LmsAsset | null
  durationSeconds: number
  published: boolean
  prerequisiteLessonId: string | null
}

type QuestionFormState = {
  courseId: string
  questionId: string | null
  questionType: LmsQuestion['questionType']
  prompt: string
  options: string[]
  correctIndex: number
  explanation: string
}

export function AdminLmsManagerView({
  snapshot, loading, error, commandError, run, busy, onRetry,
}: {
  snapshot: LmsAdminSnapshot | null
  loading: boolean
  error: string
  commandError?: string
  run: RunLms
  busy: boolean
  onRetry: () => void
}) {
  const [tab, setTab] = useState<LmsTab>('catalogue')
  const [selectedCourseId, setSelectedCourseId] = useState<string | null>(null)
  const [courseForm, setCourseForm] = useState<CourseFormState | null>(null)
  const [moduleForm, setModuleForm] = useState<ModuleFormState | null>(null)
  const [lessonForm, setLessonForm] = useState<LessonFormState | null>(null)
  const [questionForm, setQuestionForm] = useState<QuestionFormState | null>(null)
  const [lessonPreview, setLessonPreview] = useState(false)
  const [localError, setLocalError] = useState('')
  const [failed, setFailed] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState<{ title: string; description: string; action: () => Promise<boolean> } | null>(null)
  const [librarySearch, setLibrarySearch] = useState('')
  const [libraryKind, setLibraryKind] = useState<'all' | 'video' | 'pdf' | 'image'>('all')
  const [libraryUploadKind, setLibraryUploadKind] = useState<'video' | 'pdf' | 'image'>('pdf')
  const [libraryUploaded, setLibraryUploaded] = useState<LmsAsset | null>(null)
  const [dragged, setDragged] = useState<{ moduleId: string; lessonId: string } | null>(null)

  useEffect(() => {
    if (!snapshot?.courses.length) { setSelectedCourseId(null); return }
    if (!selectedCourseId || !snapshot.courses.some((course) => course.id === selectedCourseId)) {
      setSelectedCourseId(snapshot.courses[0].id)
    }
  }, [snapshot, selectedCourseId])

  const execute = async (command: LmsAdminCommand) => {
    setLocalError('')
    setFailed(false)
    const ok = await run(command)
    if (!ok) setFailed(true)
    return ok
  }

  const course = useMemo(
    () => snapshot?.courses.find((item) => item.id === selectedCourseId) ?? null,
    [snapshot, selectedCourseId],
  )

  const openCourseForm = (target: LmsAdminCourse | null) => {
    setLocalError('')
    setFailed(false)
    setCourseForm(target ? {
      courseId: target.id, title: target.title, description: target.description, objectives: target.objectives,
      category: target.category, level: target.level, estimatedMinutes: target.estimatedMinutes,
      instructor: target.instructor, accessMode: target.accessMode, memberIds: [...target.memberIds],
      cover: target.cover, quizEnabled: target.quizEnabled, quizPassScore: target.quizPassScore,
      quizMaxAttempts: target.quizMaxAttempts,
    } : {
      courseId: null, title: '', description: '', objectives: '', category: '', level: 'debutant',
      estimatedMinutes: 0, instructor: '', accessMode: 'all', memberIds: [], cover: null,
      quizEnabled: false, quizPassScore: 70, quizMaxAttempts: 3,
    })
  }

  const saveCourse = async () => {
    if (!courseForm) return
    setLocalError('')
    if (!courseForm.title.trim()) { setLocalError('Le titre de la formation est requis.'); return }
    const ok = await execute({
      kind: 'course-save',
      courseId: courseForm.courseId, title: courseForm.title, description: courseForm.description,
      objectives: courseForm.objectives, category: courseForm.category, level: courseForm.level,
      estimatedMinutes: Number(courseForm.estimatedMinutes) || 0, instructor: courseForm.instructor,
      accessMode: courseForm.accessMode, memberIds: courseForm.accessMode === 'restricted' ? courseForm.memberIds : [],
      coverAssetId: courseForm.cover?.id ?? null, quizEnabled: courseForm.quizEnabled,
      quizPassScore: Number(courseForm.quizPassScore) || 0, quizMaxAttempts: Number(courseForm.quizMaxAttempts) || 1,
    })
    if (ok) {
      const created = courseForm.courseId === null
      setCourseForm(null)
      if (created) onRetry()
    }
  }

  const saveModule = async () => {
    if (!moduleForm) return
    setLocalError('')
    if (!moduleForm.title.trim()) { setLocalError('Le titre du module est requis.'); return }
    if (await execute({
      kind: 'module-save', moduleId: moduleForm.moduleId, courseId: moduleForm.courseId,
      title: moduleForm.title, description: moduleForm.description, published: moduleForm.published,
    })) setModuleForm(null)
  }

  const openLessonForm = (moduleId: string, lesson?: LmsAdminCourse['modules'][number]['lessons'][number]) => {
    setLocalError('')
    setFailed(false)
    setLessonPreview(false)
    setLessonForm(lesson ? {
      moduleId, lessonId: lesson.id, title: lesson.title, description: lesson.description,
      kind: lesson.kind, contentMd: lesson.contentMd, asset: lesson.asset,
      durationSeconds: lesson.durationSeconds, published: lesson.published,
      prerequisiteLessonId: lesson.prerequisiteLessonId,
    } : {
      moduleId, lessonId: null, title: '', description: '', kind: 'text', contentMd: '',
      asset: null, durationSeconds: 0, published: false, prerequisiteLessonId: null,
    })
  }

  const saveLesson = async () => {
    if (!lessonForm) return
    setLocalError('')
    if (!lessonForm.title.trim()) { setLocalError('Le titre de la leçon est requis.'); return }
    if (lessonForm.kind === 'text' && !lessonForm.contentMd.trim()) { setLocalError('Le contenu texte est requis.'); return }
    if (lessonForm.kind !== 'text' && !lessonForm.asset) { setLocalError('Ajoutez le fichier de la leçon avant d’enregistrer.'); return }
    const ok = await execute({
      kind: 'lesson-save', lessonId: lessonForm.lessonId, moduleId: lessonForm.moduleId,
      title: lessonForm.title, description: lessonForm.description, lessonKind: lessonForm.kind,
      contentMd: lessonForm.kind === 'text' ? lessonForm.contentMd : '', assetId: lessonForm.kind === 'text' ? null : lessonForm.asset?.id ?? null,
      durationSeconds: lessonForm.kind === 'video' ? lessonForm.asset?.durationSeconds ?? lessonForm.durationSeconds : 0,
      published: lessonForm.published, prerequisiteLessonId: lessonForm.prerequisiteLessonId,
    })
    if (ok) setLessonForm(null)
  }

  const openQuestionForm = (courseId: string, question?: LmsQuestion) => {
    setLocalError('')
    setFailed(false)
    setQuestionForm(question ? {
      courseId, questionId: question.id, questionType: question.questionType, prompt: question.prompt,
      options: [...question.options], correctIndex: question.correctIndex, explanation: question.explanation,
    } : {
      courseId, questionId: null, questionType: 'single', prompt: '', options: ['', '', '', ''],
      correctIndex: 0, explanation: '',
    })
  }

  const saveQuestion = async () => {
    if (!questionForm) return
    setLocalError('')
    if (!questionForm.prompt.trim()) { setLocalError('La question est requise.'); return }
    const rawOptions = questionForm.questionType === 'truefalse'
      ? ['Vrai', 'Faux']
      : questionForm.options.map((option) => option.trim())
    if (rawOptions.some((option) => !option)) { setLocalError('Complétez toutes les propositions ou retirez les champs vides.'); return }
    const options = rawOptions
    if (questionForm.questionType === 'single' && options.length < 2) { setLocalError('Proposez au moins deux réponses.'); return }
    if (questionForm.correctIndex < 0 || questionForm.correctIndex >= options.length) { setLocalError('Sélectionnez la bonne réponse.'); return }
    if (await execute({
      kind: 'question-save', questionId: questionForm.questionId, courseId: questionForm.courseId,
      questionType: questionForm.questionType, prompt: questionForm.prompt, options,
      correctIndex: questionForm.correctIndex, explanation: questionForm.explanation,
    })) setQuestionForm(null)
  }

  const reorderLessons = async (moduleId: string, lessonIds: string[]) => {
    await execute({ kind: 'lessons-reorder', moduleId, lessonIds })
  }

  const onDropLesson = (module: LmsAdminModule, targetLessonId: string) => {
    if (!dragged || dragged.moduleId !== module.id || dragged.lessonId === targetLessonId) return
    const ids = module.lessons.map((lesson) => lesson.id)
    const from = ids.indexOf(dragged.lessonId)
    const to = ids.indexOf(targetLessonId)
    if (from < 0 || to < 0) return
    ids.splice(to, 0, ids.splice(from, 1)[0])
    setDragged(null)
    void reorderLessons(module.id, ids)
  }

  const moveLesson = (module: LmsAdminModule, lessonId: string, direction: -1 | 1) => {
    const ids = module.lessons.map((lesson) => lesson.id)
    const from = ids.indexOf(lessonId)
    const to = from + direction
    if (from < 0 || to < 0 || to >= ids.length) return
    ;[ids[from], ids[to]] = [ids[to], ids[from]]
    void reorderLessons(module.id, ids)
  }

  if (!snapshot) {
    if (loading) return <div className="ad-page"><AdminCard><p role="status">Chargement des formations…</p></AdminCard></div>
    return (
      <div className="ad-page">
        <AdminCard>
          <AdminEmpty icon={Lock} title="Formations non accessibles">
            {error || 'Votre rôle ne donne pas accès aux formations.'}
          </AdminEmpty>
          <div className="ad-actions"><button type="button" className="ad-btn ad-btn--primary" onClick={onRetry}>Réessayer</button></div>
        </AdminCard>
      </div>
    )
  }

  const canManage = true
  const stats = snapshot.stats
  const filteredAssets = snapshot.assets.filter((asset) => {
    if (libraryKind !== 'all' && asset.kind !== libraryKind) return false
    const term = librarySearch.trim().toLowerCase()
    return !term || `${asset.originalName} ${asset.usage.map((item) => `${item.courseTitle} ${item.lessonTitle ?? ''}`).join(' ')}`.toLowerCase().includes(term)
  })
  const allLessonImages: MarkdownAsset[] = snapshot.assets.filter((asset) => asset.kind === 'image').map((asset) => ({ id: asset.id, url: asset.url, originalName: asset.originalName }))
  const modalError = localError || (failed ? commandError || 'La modification n’a pas pu être enregistrée.' : '')

  return (
    <div className="ad-page lms-admin">
      <header className="ad-page-head">
        <div>
          <span className="ad-eyebrow">Formations</span>
          <h1>Centre de formation LMS</h1>
          <p>Créez les formations, modules, leçons vidéo, textes et PDF. Suivez la progression réelle et les évaluations.</p>
        </div>
        <div className="ad-actions ad-actions--wrap">
          <button type="button" className="ad-btn ad-btn--primary" onClick={() => openCourseForm(null)}>
            <Plus size={15} aria-hidden="true" /> Nouvelle formation
          </button>
        </div>
      </header>

      <div className="ad-tabbar" role="tablist" aria-label="Sections LMS">
        <button type="button" role="tab" aria-selected={tab === 'catalogue'} className={`ad-tab${tab === 'catalogue' ? ' is-active' : ''}`} onClick={() => setTab('catalogue')}><BookOpen size={15} aria-hidden="true" /> Catalogue et éditeur</button>
        <button type="button" role="tab" aria-selected={tab === 'bibliotheque'} className={`ad-tab${tab === 'bibliotheque' ? ' is-active' : ''}`} onClick={() => setTab('bibliotheque')}><Library size={15} aria-hidden="true" /> Bibliothèque de fichiers ({snapshot.assets.length})</button>
        <button type="button" role="tab" aria-selected={tab === 'statistiques'} className={`ad-tab${tab === 'statistiques' ? ' is-active' : ''}`} onClick={() => setTab('statistiques')}><Layers size={15} aria-hidden="true" /> Statistiques</button>
      </div>

      {failed && modalError && !courseForm && !moduleForm && !lessonForm && !questionForm && (
        <div className="ad-error-banner" role="alert">{modalError}</div>
      )}

      <div className="ad-mini-stats">
        <div><span>Formations</span><strong>{stats.coursesTotal}</strong><small>{stats.coursesPublished} publiée(s) · {stats.coursesDraft} brouillon(s)</small></div>
        <div><span>Inscriptions</span><strong>{stats.enrollmentsTotal}</strong><small>{stats.completionRate}% de complétion</small></div>
        <div><span>Évaluations</span><strong>{stats.attemptsTotal}</strong><small>Score moyen : {stats.averageScore}%</small></div>
        <div><span>Certificats délivrés</span><strong>{stats.certificatesTotal}</strong><small>{stats.learnersNotCompleted} apprenant(s) en cours</small></div>
      </div>

      {tab === 'catalogue' && (
        <>
          <AdminCard title="Catalogue des formations" subtitle="Sélectionnez une formation pour gérer ses modules et leçons.">
            {snapshot.courses.length === 0 ? (
              <AdminEmpty icon={BookOpen} title="Aucune formation">
                Créez une première formation avec le bouton « Nouvelle formation ».
              </AdminEmpty>
            ) : (
              <div className="ad-table-wrap">
                <table className="ad-table">
                  <thead>
                    <tr><th>Formation</th><th>Statut</th><th>Accès</th><th>Modules / leçons</th><th>Inscrits</th><th>Progression</th><th /></tr>
                  </thead>
                  <tbody>
                    {snapshot.courses.map((item) => {
                      const lessonsCount = item.modules.reduce((sum, module) => sum + module.lessons.length, 0)
                      const completion = item.stats.enrolledCount > 0 ? Math.round((item.stats.completedCount / item.stats.enrolledCount) * 100) : 0
                      return (
                        <tr key={item.id} className={item.id === selectedCourseId ? 'is-selected' : undefined}>
                          <td><strong>{item.title}</strong><small>{item.category || 'Sans catégorie'} · {lmsLevelLabels[item.level]}</small></td>
                          <td><StatusPill tone={item.status === 'published' ? 'green' : item.status === 'draft' ? 'amber' : 'slate'}>{lmsStatusLabels[item.status]}</StatusPill></td>
                          <td>{lmsAccessLabels[item.accessMode]}</td>
                          <td>{item.modules.length} / {lessonsCount}</td>
                          <td>{item.stats.enrolledCount}</td>
                          <td>{completion}%</td>
                          <td>
                            <div className="ad-actions">
                              <button type="button" className="ad-btn ad-btn--ghost ad-btn--small" onClick={() => setSelectedCourseId(item.id)}>
                                {item.id === selectedCourseId ? 'Ouverte' : 'Ouvrir'}
                              </button>
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </AdminCard>

          {course ? (
            <AdminCard
              title={course.title}
              subtitle={`${lmsStatusLabels[course.status]} · ${lmsAccessLabels[course.accessMode]} · ${course.stats.enrolledCount} inscrit(s) · ${course.stats.lessonsViewed} consultation(s) de leçon`}
              action={(
                <div className="ad-actions ad-actions--wrap">
                  <button type="button" className="ad-btn ad-btn--ghost ad-btn--small" onClick={() => openCourseForm(course)} disabled={busy}><Pencil size={13} aria-hidden="true" /> Modifier</button>
                  <button type="button" className="ad-btn ad-btn--ghost ad-btn--small" onClick={() => { void execute({ kind: 'course-duplicate', courseId: course.id }) }} disabled={busy}><Copy size={13} aria-hidden="true" /> Dupliquer</button>
                  {course.status !== 'published' && (
                    <button type="button" className="ad-btn ad-btn--primary ad-btn--small" onClick={() => { void execute({ kind: 'course-status', courseId: course.id, status: 'published' }) }} disabled={busy}><CheckCircle2 size={13} aria-hidden="true" /> Publier</button>
                  )}
                  {course.status === 'published' && (
                    <button type="button" className="ad-btn ad-btn--ghost ad-btn--small" onClick={() => { void execute({ kind: 'course-status', courseId: course.id, status: 'draft' }) }} disabled={busy}><Lock size={13} aria-hidden="true" /> Dépublier</button>
                  )}
                  {course.status !== 'archived' && (
                    <button type="button" className="ad-btn ad-btn--ghost ad-btn--small" onClick={() => {
                      setConfirmDelete({
                        title: 'Archiver cette formation ?',
                        description: `« ${course.title} » ne sera plus accessible aux membres. Les inscriptions et résultats sont conservés.`,
                        action: () => execute({ kind: 'course-status', courseId: course.id, status: 'archived' }),
                      })
                    }} disabled={busy}><Archive size={13} aria-hidden="true" /> Archiver</button>
                  )}
                  <button type="button" className="ad-btn ad-btn--danger ad-btn--small" onClick={() => {
                    setConfirmDelete({
                      title: 'Supprimer cette formation ?',
                      description: course.stats.enrolledCount > 0
                        ? 'Cette formation possède des inscriptions : la suppression sera refusée. Utilisez l’archivage.'
                        : `« ${course.title} » et ses modules, leçons et questions seront supprimés définitivement.`,
                      action: () => execute({ kind: 'course-delete', courseId: course.id }),
                    })
                  }} disabled={busy}><Trash2 size={13} aria-hidden="true" /> Supprimer</button>
                </div>
              )}
            >
              <div className="lms-admin__course-overview">
                {course.cover && <img src={course.cover.url} alt="" className="lms-admin__cover" />}
                <div>
                  <p>{course.description || <span className="ad-muted">Aucune description.</span>}</p>
                  {course.objectives && <p className="ad-pre"><strong>Objectifs :</strong> {course.objectives}</p>}
                  <div className="ad-detail-badges">
                    <StatusPill tone="cyan">{lmsLevelLabels[course.level]}</StatusPill>
                    {course.instructor && <StatusPill tone="slate">{course.instructor}</StatusPill>}
                    <StatusPill tone="slate">{course.estimatedMinutes > 0 ? `${course.estimatedMinutes} min` : 'Durée non définie'}</StatusPill>
                    <StatusPill tone={course.quizEnabled ? 'green' : 'slate'}>Quiz {course.quizEnabled ? `· seuil ${course.quizPassScore}% · ${course.quizMaxAttempts} tentative(s)` : 'désactivé'}</StatusPill>
                  </div>
                </div>
              </div>

              <div className="ad-subblock">
                <div className="ad-list__head">
                  <h3><FolderOpen size={16} aria-hidden="true" /> Modules ({course.modules.length})</h3>
                  {canManage && (
                    <button type="button" className="ad-btn ad-btn--primary ad-btn--small" onClick={() => {
                      setLocalError(''); setFailed(false)
                      setModuleForm({ courseId: course.id, moduleId: null, title: '', description: '', published: false })
                    }}><Plus size={14} aria-hidden="true" /> Ajouter un module</button>
                  )}
                </div>
                {course.modules.length === 0 ? (
                  <p className="ad-muted">Aucun module. Ajoutez un module, puis créez ses leçons vidéo, texte ou PDF.</p>
                ) : (
                  <div className="lms-admin__modules">
                    {course.modules.map((module, moduleIndex) => (
                      <article key={module.id} className="lms-admin__module">
                        <div className="lms-admin__module-head">
                          <div>
                            <strong>{moduleIndex + 1}. {module.title}</strong>
                            {module.description && <small>{module.description}</small>}
                          </div>
                          <div className="ad-actions ad-actions--wrap">
                            <StatusPill tone={module.published ? 'green' : 'amber'}>{module.published ? 'Module publié' : 'Module brouillon'}</StatusPill>
                            <button type="button" className="ad-btn ad-btn--ghost ad-btn--small" title="Monter le module" aria-label="Monter le module" disabled={busy || moduleIndex === 0} onClick={() => { void execute({ kind: 'module-move', moduleId: module.id, direction: 'up' }) }}><ArrowUp size={13} aria-hidden="true" /></button>
                            <button type="button" className="ad-btn ad-btn--ghost ad-btn--small" title="Descendre le module" aria-label="Descendre le module" disabled={busy || moduleIndex === course.modules.length - 1} onClick={() => { void execute({ kind: 'module-move', moduleId: module.id, direction: 'down' }) }}><ArrowDown size={13} aria-hidden="true" /></button>
                            <button type="button" className="ad-btn ad-btn--ghost ad-btn--small" onClick={() => {
                              setLocalError(''); setFailed(false)
                              setModuleForm({ courseId: course.id, moduleId: module.id, title: module.title, description: module.description, published: module.published })
                            }}><Pencil size={13} aria-hidden="true" /> Modifier</button>
                            <button type="button" className="ad-btn ad-btn--ghost ad-btn--small" onClick={() => { void execute({ kind: 'module-save', moduleId: module.id, courseId: course.id, title: module.title, description: module.description, published: !module.published }) }} disabled={busy}>{module.published ? 'Dépublier' : 'Publier'}</button>
                            <button type="button" className="ad-btn ad-btn--danger ad-btn--small" onClick={() => setConfirmDelete({
                              title: 'Supprimer ce module ?',
                              description: `« ${module.title} » et toutes ses leçons seront supprimés.`,
                              action: () => execute({ kind: 'module-delete', moduleId: module.id }),
                            })} disabled={busy}><Trash2 size={13} aria-hidden="true" /></button>
                          </div>
                        </div>
                        <div className="lms-admin__lessons-head">
                          <span>Leçons ({module.lessons.length}) · glissez-déposez ou utilisez les flèches pour réorganiser</span>
                          <button type="button" className="ad-btn ad-btn--primary ad-btn--small" onClick={() => openLessonForm(module.id)}><Plus size={13} aria-hidden="true" /> Ajouter une leçon</button>
                        </div>
                        {module.lessons.length === 0 ? (
                          <p className="ad-muted">Aucune leçon dans ce module.</p>
                        ) : (
                          <ul className="lms-admin__lessons">
                            {module.lessons.map((lesson, lessonIndex) => (
                              <li
                                key={lesson.id}
                                className={`lms-admin__lesson${dragged?.lessonId === lesson.id ? ' is-dragging' : ''}`}
                                draggable
                                onDragStart={() => setDragged({ moduleId: module.id, lessonId: lesson.id })}
                                onDragOver={(event) => event.preventDefault()}
                                onDrop={() => onDropLesson(module, lesson.id)}
                                onDragEnd={() => setDragged(null)}
                              >
                                <span className="lms-admin__drag" title="Glisser pour réorganiser" aria-hidden="true">⋮⋮</span>
                                <span className="lms-admin__lesson-icon">
                                  {lesson.kind === 'video' ? <Video size={16} aria-hidden="true" /> : lesson.kind === 'pdf' ? <FileText size={16} aria-hidden="true" /> : <BookOpen size={16} aria-hidden="true" />}
                                </span>
                                <div className="lms-admin__lesson-copy">
                                  <strong>{lesson.title}</strong>
                                  <small>
                                    {lesson.kind === 'video' ? 'Vidéo' : lesson.kind === 'pdf' ? 'PDF' : 'Texte'}
                                    {lesson.durationSeconds > 0 ? ` · ${formatDuration(lesson.durationSeconds)}` : ''}
                                    {lesson.asset ? ` · ${lesson.asset.originalName}` : ''}
                                    {lesson.prerequisiteLessonId ? ' · Prérequis défini' : ''}
                                  </small>
                                </div>
                                <StatusPill tone={lesson.published ? 'green' : 'amber'}>{lesson.published ? 'Publiée' : 'Brouillon'}</StatusPill>
                                <div className="ad-actions ad-actions--wrap">
                                  <button type="button" className="ad-btn ad-btn--ghost ad-btn--small" aria-label="Monter la leçon" disabled={busy || lessonIndex === 0} onClick={() => moveLesson(module, lesson.id, -1)}><ArrowUp size={12} aria-hidden="true" /></button>
                                  <button type="button" className="ad-btn ad-btn--ghost ad-btn--small" aria-label="Descendre la leçon" disabled={busy || lessonIndex === module.lessons.length - 1} onClick={() => moveLesson(module, lesson.id, 1)}><ArrowDown size={12} aria-hidden="true" /></button>
                                  <button type="button" className="ad-btn ad-btn--ghost ad-btn--small" onClick={() => { void execute({ kind: 'lesson-publish', lessonId: lesson.id, published: !lesson.published }) }} disabled={busy}>{lesson.published ? 'Dépublier' : 'Publier'}</button>
                                  <button type="button" className="ad-btn ad-btn--ghost ad-btn--small" onClick={() => openLessonForm(module.id, lesson)}><Pencil size={12} aria-hidden="true" /> Modifier</button>
                                  <button type="button" className="ad-btn ad-btn--danger ad-btn--small" onClick={() => setConfirmDelete({
                                    title: 'Supprimer cette leçon ?',
                                    description: `« ${lesson.title} » sera supprimée. Le fichier associé reste dans la bibliothèque.`,
                                    action: () => execute({ kind: 'lesson-delete', lessonId: lesson.id }),
                                  })} disabled={busy}><Trash2 size={12} aria-hidden="true" /></button>
                                </div>
                              </li>
                            ))}
                          </ul>
                        )}
                      </article>
                    ))}
                  </div>
                )}
              </div>

              <div className="ad-subblock">
                <div className="ad-list__head">
                  <h3><ListChecks size={16} aria-hidden="true" /> Évaluation finale ({course.questions.length} question{course.questions.length > 1 ? 's' : ''})</h3>
                  <button type="button" className="ad-btn ad-btn--primary ad-btn--small" onClick={() => openQuestionForm(course.id)} disabled={busy}><Plus size={14} aria-hidden="true" /> Ajouter une question</button>
                </div>
                {!course.quizEnabled && <p className="ad-inline-note"><Info size={13} aria-hidden="true" /> Activez le quiz dans « Modifier » pour que les membres puissent passer l’évaluation.</p>}
                {course.questions.length === 0 ? (
                  <p className="ad-muted">Aucune question enregistrée.</p>
                ) : (
                  <ul className="ad-list">
                    {course.questions.map((question, questionIndex) => (
                      <li key={question.id} className="ad-list__item">
                        <div className="ad-list__head">
                          <strong>{questionIndex + 1}. {question.prompt}</strong>
                          <div className="ad-actions">
                            <button type="button" className="ad-btn ad-btn--ghost ad-btn--small" onClick={() => openQuestionForm(course.id, question)}><Pencil size={12} aria-hidden="true" /> Modifier</button>
                            <button type="button" className="ad-btn ad-btn--danger ad-btn--small" onClick={() => setConfirmDelete({
                              title: 'Supprimer cette question ?',
                              description: question.prompt,
                              action: () => execute({ kind: 'question-delete', questionId: question.id }),
                            })} disabled={busy}><Trash2 size={12} aria-hidden="true" /></button>
                          </div>
                        </div>
                        <p>Type : {question.questionType === 'truefalse' ? 'Vrai / Faux' : 'Choix unique'} · Bonne réponse : <strong>{question.options[question.correctIndex]}</strong></p>
                        <small>Réponses : {question.options.map((option, index) => `${index + 1}. ${option}`).join(' · ')}</small>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </AdminCard>
          ) : null}
        </>
      )}

      {tab === 'bibliotheque' && (
        <>
          <AdminCard title="Importer un fichier" subtitle="Les fichiers sont stockés dans un espace privé. Ils ne sont servis que par des liens temporaires signés.">
            <div className="lms-library-upload">
              <label className="ad-field">
                <span>Type de fichier</span>
                <select className="ad-select" value={libraryUploadKind} onChange={(event) => { setLibraryUploadKind(event.target.value as 'video' | 'pdf' | 'image'); setLibraryUploaded(null) }}>
                  <option value="pdf">Document PDF</option>
                  <option value="video">Vidéo MP4 / WebM</option>
                  <option value="image">Image JPEG / PNG / WebP</option>
                </select>
              </label>
              <AssetUploader
                key={`${libraryUploadKind}-${libraryUploaded?.id ?? 'new'}`}
                kind={libraryUploadKind}
                value={libraryUploaded}
                onChange={setLibraryUploaded}
                onUploaded={onRetry}
              />
            </div>
            <p className="ad-inline-note"><Info size={13} aria-hidden="true" /> Les vidéos sont diffusées par flux avec support des plages (lecture sans charger tout le fichier) et reprise de position.</p>
          </AdminCard>

          <AdminCard
            title={`Bibliothèque de fichiers (${filteredAssets.length})`}
            subtitle="Recherchez, prévisualisez et supprimez les fichiers inutilisés."
            action={(
              <div className="ad-actions ad-actions--wrap">
                <div className="ad-input-icon">
                  <Search size={15} aria-hidden="true" />
                  <input className="ad-input" type="search" placeholder="Nom, formation, leçon…" value={librarySearch} onChange={(event) => setLibrarySearch(event.target.value)} aria-label="Rechercher un fichier" />
                </div>
                <select className="ad-select" value={libraryKind} onChange={(event) => setLibraryKind(event.target.value as typeof libraryKind)} aria-label="Filtrer par type">
                  <option value="all">Tous les types</option>
                  <option value="video">Vidéos</option>
                  <option value="pdf">PDF</option>
                  <option value="image">Images</option>
                </select>
              </div>
            )}
          >
            {filteredAssets.length === 0 ? (
              <AdminEmpty icon={Library} title={snapshot.assets.length === 0 ? 'Aucun fichier importé' : 'Aucun fichier ne correspond aux filtres'}>
                {snapshot.assets.length === 0 ? 'Importez une vidéo, un PDF ou une image pour les utiliser dans les leçons.' : 'Modifiez la recherche ou le type.'}
              </AdminEmpty>
            ) : (
              <div className="ad-table-wrap">
                <table className="ad-table">
                  <thead>
                    <tr><th>Fichier</th><th>Type</th><th>Taille</th><th>Importé le</th><th>Utilisation</th><th /></tr>
                  </thead>
                  <tbody>
                    {filteredAssets.map((asset) => (
                      <tr key={asset.id}>
                        <td>
                          <strong>{asset.originalName}</strong>
                          <small>{asset.durationSeconds ? formatDuration(asset.durationSeconds) : asset.mime}</small>
                        </td>
                        <td><StatusPill tone={asset.kind === 'video' ? 'violet' : asset.kind === 'pdf' ? 'cyan' : 'amber'}>{asset.kind === 'video' ? 'Vidéo' : asset.kind === 'pdf' ? 'PDF' : 'Image'}</StatusPill></td>
                        <td>{formatFileSize(asset.sizeBytes)}</td>
                        <td>{formatDateTimeSafe(asset.createdAt)}</td>
                        <td>
                          {asset.usage.length === 0 ? <span className="ad-muted">Non utilisé</span> : asset.usage.map((usage, index) => (
                            <small key={index}>{usage.courseTitle}{usage.lessonTitle ? ` · ${usage.lessonTitle}` : ' · Couverture'}</small>
                          ))}
                        </td>
                        <td>
                          <div className="ad-actions ad-actions--wrap">
                            <a className="ad-btn ad-btn--ghost ad-btn--small" href={asset.url} target="_blank" rel="noopener noreferrer"><FolderOpen size={13} aria-hidden="true" /> Ouvrir</a>
                            <button type="button" className="ad-btn ad-btn--danger ad-btn--small" disabled={busy || asset.usage.length > 0} title={asset.usage.length > 0 ? 'Fichier utilisé' : undefined} onClick={() => setConfirmDelete({
                              title: 'Supprimer ce fichier ?',
                              description: `${asset.originalName} sera supprimé définitivement du stockage privé.`,
                              action: () => execute({ kind: 'asset-delete', assetId: asset.id }),
                            })}><Trash2 size={13} aria-hidden="true" /></button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </AdminCard>
        </>
      )}

      {tab === 'statistiques' && (
        <>
          <div className="ad-mini-stats ad-mini-stats--grid">
            <div><span>Formations publiées</span><strong>{stats.coursesPublished} / {stats.coursesTotal}</strong><small>{stats.coursesArchived} archivée(s)</small></div>
            <div><span>Inscriptions totales</span><strong>{stats.enrollmentsTotal}</strong><small>{stats.learnersNotCompleted} apprenant(s) n’ont pas terminé</small></div>
            <div><span>Taux de complétion</span><strong>{stats.completionRate}%</strong><small>Calculé sur les inscriptions réelles</small></div>
            <div><span>Score moyen aux évaluations</span><strong>{stats.averageScore}%</strong><small>{stats.attemptsTotal} tentative(s)</small></div>
            <div><span>Certificats délivrés</span><strong>{stats.certificatesTotal}</strong><small>Résultats réels enregistrés</small></div>
            <div><span>Consultations de leçons</span><strong>{stats.lessonsViewed}</strong><small>Progression enregistrée par les membres</small></div>
          </div>
          <AdminCard title="Formations les plus suivies" subtitle="Classement par nombre réel d’inscriptions.">
            {stats.popularCourses.length === 0 ? (
              <AdminEmpty icon={BookOpen} title="Aucune formation">Les statistiques apparaîtront après la création des formations.</AdminEmpty>
            ) : (
              <div className="ad-table-wrap">
                <table className="ad-table">
                  <thead><tr><th>Formation</th><th>Inscrits</th><th>Terminée(s)</th><th>Taux de complétion</th></tr></thead>
                  <tbody>
                    {stats.popularCourses.map((item) => (
                      <tr key={item.id}>
                        <td><strong>{item.title}</strong></td>
                        <td>{item.enrolledCount}</td>
                        <td>{item.completedCount}</td>
                        <td>{item.enrolledCount > 0 ? Math.round((item.completedCount / item.enrolledCount) * 100) : 0}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </AdminCard>
        </>
      )}

      {courseForm && (
        <AdminModal title={courseForm.courseId ? 'Modifier la formation' : 'Nouvelle formation'} subtitle="Informations générales, accès et évaluation." onClose={() => { if (!busy) setCourseForm(null) }} wide>
          {modalError && <div className="ad-error-banner" role="alert">{modalError}</div>}
          <div className="ad-form">
            <label className="ad-field"><span>Titre *</span><input className="ad-input" maxLength={160} value={courseForm.title} onChange={(event) => setCourseForm({ ...courseForm, title: event.target.value })} /></label>
            <div className="ad-grid ad-grid--two">
              <label className="ad-field"><span>Catégorie</span><input className="ad-input" maxLength={80} value={courseForm.category} onChange={(event) => setCourseForm({ ...courseForm, category: event.target.value })} /></label>
              <label className="ad-field"><span>Formateur</span><input className="ad-input" maxLength={160} value={courseForm.instructor} onChange={(event) => setCourseForm({ ...courseForm, instructor: event.target.value })} /></label>
              <label className="ad-field"><span>Niveau de difficulté</span>
                <select className="ad-select" value={courseForm.level} onChange={(event) => setCourseForm({ ...courseForm, level: event.target.value as CourseFormState['level'] })}>
                  <option value="debutant">Débutant</option>
                  <option value="intermediaire">Intermédiaire</option>
                  <option value="avance">Avancé</option>
                </select>
              </label>
              <label className="ad-field"><span>Durée estimée (minutes)</span><input className="ad-input" type="number" min={0} max={100000} value={courseForm.estimatedMinutes} onChange={(event) => setCourseForm({ ...courseForm, estimatedMinutes: Number(event.target.value) })} /></label>
            </div>
            <label className="ad-field"><span>Description</span><textarea className="ad-textarea" rows={3} maxLength={4000} value={courseForm.description} onChange={(event) => setCourseForm({ ...courseForm, description: event.target.value })} /></label>
            <label className="ad-field"><span>Objectifs pédagogiques</span><textarea className="ad-textarea" rows={3} maxLength={4000} value={courseForm.objectives} onChange={(event) => setCourseForm({ ...courseForm, objectives: event.target.value })} /></label>
            <div className="ad-field">
              <span>Image de couverture</span>
              <AssetUploader kind="image" value={courseForm.cover} onChange={(cover) => setCourseForm({ ...courseForm, cover })} onUploaded={onRetry} />
            </div>
            <label className="ad-field"><span>Conditions d’accès</span>
              <select className="ad-select" value={courseForm.accessMode} onChange={(event) => setCourseForm({ ...courseForm, accessMode: event.target.value as CourseFormState['accessMode'] })}>
                <option value="all">Tous les membres actifs</option>
                <option value="restricted">Membres autorisés uniquement</option>
                <option value="save">Membres ayant accès à SAVE</option>
                <option value="sci-di">Membres ayant accès à SCI-DI</option>
              </select>
            </label>
            {courseForm.accessMode === 'restricted' && (
              <div className="ad-field">
                <span>Membres autorisés ({courseForm.memberIds.length})</span>
                <div className="lms-member-picker">
                  {snapshot.members.length === 0 && <p className="ad-muted">Aucun membre actif.</p>}
                  {snapshot.members.map((item) => {
                    const checked = courseForm.memberIds.includes(item.id)
                    return (
                      <label key={item.id} className="lms-member-picker__row">
                        <input type="checkbox" checked={checked} onChange={(event) => {
                          setCourseForm({
                            ...courseForm,
                            memberIds: event.target.checked
                              ? [...courseForm.memberIds, item.id]
                              : courseForm.memberIds.filter((id) => id !== item.id),
                          })
                        }} />
                        <span>{item.firstName} {item.lastName} <small>{item.humanetId}</small></span>
                      </label>
                    )
                  })}
                </div>
              </div>
            )}
            <div className="ad-grid ad-grid--two">
              <label className="ad-field"><span>Évaluation finale</span>
                <select className="ad-select" value={courseForm.quizEnabled ? 'yes' : 'no'} onChange={(event) => setCourseForm({ ...courseForm, quizEnabled: event.target.value === 'yes' })}>
                  <option value="no">Désactivée</option>
                  <option value="yes">Activée (quiz à choix unique / vrai-faux)</option>
                </select>
              </label>
              <div className="ad-grid ad-grid--two">
                <label className="ad-field"><span>Seuil de réussite (%)</span><input className="ad-input" type="number" min={0} max={100} value={courseForm.quizPassScore} onChange={(event) => setCourseForm({ ...courseForm, quizPassScore: Number(event.target.value) })} /></label>
                <label className="ad-field"><span>Tentatives maximum</span><input className="ad-input" type="number" min={1} max={20} value={courseForm.quizMaxAttempts} onChange={(event) => setCourseForm({ ...courseForm, quizMaxAttempts: Number(event.target.value) })} /></label>
              </div>
            </div>
            <div className="ad-actions">
              <button type="button" className="ad-btn ad-btn--primary" onClick={() => { void saveCourse() }} disabled={busy}><Save size={14} aria-hidden="true" /> {busy ? 'Enregistrement…' : 'Enregistrer la formation'}</button>
              <button type="button" className="ad-btn ad-btn--ghost" onClick={() => setCourseForm(null)} disabled={busy}>Annuler</button>
            </div>
          </div>
        </AdminModal>
      )}

      {moduleForm && (
        <AdminModal title={moduleForm.moduleId ? 'Modifier le module' : 'Nouveau module'} subtitle="Les modules organisent les leçons d’une formation." onClose={() => { if (!busy) setModuleForm(null) }}>
          {modalError && <div className="ad-error-banner" role="alert">{modalError}</div>}
          <div className="ad-form">
            <label className="ad-field"><span>Titre du module *</span><input className="ad-input" maxLength={160} value={moduleForm.title} onChange={(event) => setModuleForm({ ...moduleForm, title: event.target.value })} /></label>
            <label className="ad-field"><span>Description</span><textarea className="ad-textarea" rows={3} maxLength={2000} value={moduleForm.description} onChange={(event) => setModuleForm({ ...moduleForm, description: event.target.value })} /></label>
            <label className="lms-check"><input type="checkbox" checked={moduleForm.published} onChange={(event) => setModuleForm({ ...moduleForm, published: event.target.checked })} /> Publier ce module (les leçons publiées deviennent visibles)</label>
            <div className="ad-actions">
              <button type="button" className="ad-btn ad-btn--primary" onClick={() => { void saveModule() }} disabled={busy}><Save size={14} aria-hidden="true" /> Enregistrer</button>
              <button type="button" className="ad-btn ad-btn--ghost" onClick={() => setModuleForm(null)} disabled={busy}>Annuler</button>
            </div>
          </div>
        </AdminModal>
      )}

      {lessonForm && course && (
        <AdminModal title={lessonForm.lessonId ? 'Modifier la leçon' : 'Nouvelle leçon'} subtitle="Choisissez le type de contenu pédagogique : vidéo, texte riche ou PDF." onClose={() => { if (!busy) setLessonForm(null) }} wide>
          {modalError && <div className="ad-error-banner" role="alert">{modalError}</div>}
          <div className="ad-form">
            <div className="ad-grid ad-grid--two">
              <label className="ad-field"><span>Titre de la leçon *</span><input className="ad-input" maxLength={160} value={lessonForm.title} onChange={(event) => setLessonForm({ ...lessonForm, title: event.target.value })} /></label>
              <label className="ad-field"><span>Type de contenu</span>
                <select className="ad-select" value={lessonForm.kind} onChange={(event) => {
                  const kind = event.target.value as LessonFormState['kind']
                  setLessonForm({ ...lessonForm, kind, asset: kind === lessonForm.kind ? lessonForm.asset : null, contentMd: kind === 'text' ? lessonForm.contentMd : '', durationSeconds: 0 })
                }}>
                  <option value="text">Texte riche (éditeur intégré)</option>
                  <option value="video">Vidéo (MP4 ou WebM)</option>
                  <option value="pdf">Document PDF</option>
                </select>
              </label>
            </div>
            <label className="ad-field"><span>Description</span><textarea className="ad-textarea" rows={2} maxLength={2000} value={lessonForm.description} onChange={(event) => setLessonForm({ ...lessonForm, description: event.target.value })} /></label>

            {lessonForm.kind === 'text' && (
              <div className="ad-field">
                <span>Contenu pédagogique *</span>
                <MarkdownToolbar onInsert={(before, after = '', placeholder = '') => {
                  const textarea = document.getElementById('lms-text-editor') as HTMLTextAreaElement | null
                  const current = lessonForm.contentMd
                  const start = textarea?.selectionStart ?? current.length
                  const end = textarea?.selectionEnd ?? current.length
                  const selected = current.slice(start, end) || placeholder
                  const next = `${current.slice(0, start)}${before}${selected}${after}${current.slice(end)}`
                  setLessonForm({ ...lessonForm, contentMd: next })
                  requestAnimationFrame(() => {
                    const editor = document.getElementById('lms-text-editor') as HTMLTextAreaElement | null
                    if (editor) {
                      editor.focus()
                      const position = start + before.length + selected.length + after.length
                      editor.setSelectionRange(position, position)
                    }
                  })
                }} />
                {allLessonImages.length > 0 && (
                  <div className="lms-image-insert">
                    <span>Insérer une image :</span>
                    {allLessonImages.map((image) => (
                      <button key={image.id} type="button" className="ad-btn ad-btn--ghost ad-btn--small" title={image.originalName} onClick={() => {
                        const asset = snapshot.assets.find((item) => item.id === image.id)
                        if (!asset) return
                        setLessonForm({ ...lessonForm, contentMd: `${lessonForm.contentMd}\n\n![${asset.originalName.replace(/[\]\\]/g, '')}](asset:${asset.id})\n` })
                      }}><ImageIcon size={12} aria-hidden="true" /> {(image.originalName ?? 'Image').slice(0, 18)}</button>
                    ))}
                  </div>
                )}
                <div className="ad-actions">
                  <button type="button" className="ad-btn ad-btn--ghost ad-btn--small" onClick={() => setLessonPreview((value) => !value)}>
                    {lessonPreview ? 'Revenir à l’édition' : 'Prévisualiser le rendu'}
                  </button>
                </div>
                {lessonPreview ? (
                  <div className="lms-admin-preview"><MarkdownView content={lessonForm.contentMd || '_Aucun contenu._'} images={allLessonImages} /></div>
                ) : (
                  <textarea id="lms-text-editor" className="ad-textarea lms-editor" rows={14} maxLength={60000} value={lessonForm.contentMd} onChange={(event) => setLessonForm({ ...lessonForm, contentMd: event.target.value })} placeholder="Rédigez le cours ici. Utilisez la barre d’outils pour les titres, listes, liens, tableaux, citations et blocs de code." />
                )}
                <small className="ad-muted">Le contenu est stocké en texte structuré puis rendu sans exécuter de code HTML. {lessonForm.contentMd.length} / 60000 caractères.</small>
              </div>
            )}
            {lessonForm.kind === 'video' && (
              <div className="ad-field">
                <span>Fichier vidéo *</span>
                <AssetUploader kind="video" value={lessonForm.asset} onChange={(asset) => setLessonForm({ ...lessonForm, asset, durationSeconds: asset?.durationSeconds ?? 0 })} onUploaded={onRetry} />
                <small className="ad-muted">MP4 ou WebM. La lecture reprend à la dernière position enregistrée. Le format MOV exige une conversion serveur, absente sur ce serveur.</small>
              </div>
            )}
            {lessonForm.kind === 'pdf' && (
              <div className="ad-field">
                <span>Document PDF *</span>
                <AssetUploader kind="pdf" value={lessonForm.asset} onChange={(asset) => setLessonForm({ ...lessonForm, asset })} onUploaded={onRetry} />
                <small className="ad-muted">Le membre consulte le PDF dans une visionneuse intégrée et peut le télécharger.</small>
              </div>
            )}

            <div className="ad-grid ad-grid--two">
              <label className="ad-field"><span>Prérequis (facultatif)</span>
                <select className="ad-select" value={lessonForm.prerequisiteLessonId ?? ''} onChange={(event) => setLessonForm({ ...lessonForm, prerequisiteLessonId: event.target.value || null })}>
                  <option value="">Aucun prérequis</option>
                  {course.modules.flatMap((module) => module.lessons).filter((lesson) => lesson.id !== lessonForm.lessonId).map((lesson) => (
                    <option key={lesson.id} value={lesson.id}>{lesson.title}</option>
                  ))}
                </select>
              </label>
              <label className="ad-field"><span>Publication</span>
                <select className="ad-select" value={lessonForm.published ? 'yes' : 'no'} onChange={(event) => setLessonForm({ ...lessonForm, published: event.target.value === 'yes' })}>
                  <option value="no">Brouillon (invisible des membres)</option>
                  <option value="yes">Publiée</option>
                </select>
              </label>
            </div>
            <div className="ad-actions">
              <button type="button" className="ad-btn ad-btn--primary" onClick={() => { void saveLesson() }} disabled={busy}><Save size={14} aria-hidden="true" /> {busy ? 'Enregistrement…' : 'Enregistrer la leçon'}</button>
              <button type="button" className="ad-btn ad-btn--ghost" onClick={() => setLessonForm(null)} disabled={busy}>Fermer</button>
            </div>
          </div>
        </AdminModal>
      )}

      {questionForm && (
        <AdminModal title={questionForm.questionId ? 'Modifier la question' : 'Nouvelle question'} subtitle="Les bonnes réponses restent côté serveur et ne sont jamais envoyées aux membres." onClose={() => { if (!busy) setQuestionForm(null) }} wide>
          {modalError && <div className="ad-error-banner" role="alert">{modalError}</div>}
          <div className="ad-form">
            <label className="ad-field"><span>Type de question</span>
              <select className="ad-select" value={questionForm.questionType} onChange={(event) => {
                const questionType = event.target.value as QuestionFormState['questionType']
                setQuestionForm({ ...questionForm, questionType, options: questionType === 'truefalse' ? ['Vrai', 'Faux'] : ['', '', '', ''], correctIndex: 0 })
              }}>
                <option value="single">Choix unique (plusieurs propositions)</option>
                <option value="truefalse">Vrai ou Faux</option>
              </select>
            </label>
            <label className="ad-field"><span>Question *</span><textarea className="ad-textarea" rows={2} maxLength={1000} value={questionForm.prompt} onChange={(event) => setQuestionForm({ ...questionForm, prompt: event.target.value })} /></label>
            {questionForm.questionType === 'single' ? (
              <div className="ad-field">
                <span>Propositions (cochez la bonne réponse)</span>
                {questionForm.options.map((option, index) => (
                  <div key={index} className="lms-question-option">
                    <input type="radio" name="correct-answer" checked={questionForm.correctIndex === index} onChange={() => setQuestionForm({ ...questionForm, correctIndex: index })} aria-label={`Bonne réponse pour la proposition ${index + 1}`} />
                    <input className="ad-input" maxLength={300} placeholder={`Proposition ${index + 1}`} value={option} onChange={(event) => {
                      const next = [...questionForm.options]
                      next[index] = event.target.value
                      setQuestionForm({ ...questionForm, options: next })
                    }} />
                    {questionForm.options.length > 2 && (
                      <button type="button" className="ad-btn ad-btn--ghost ad-btn--small" onClick={() => {
                        const next = questionForm.options.filter((_, optionIndex) => optionIndex !== index)
                        setQuestionForm({ ...questionForm, options: next, correctIndex: Math.min(questionForm.correctIndex, next.length - 1) })
                      }} aria-label="Retirer cette proposition"><X size={13} aria-hidden="true" /></button>
                    )}
                  </div>
                ))}
                {questionForm.options.length < 6 && (
                  <button type="button" className="ad-btn ad-btn--ghost ad-btn--small" onClick={() => setQuestionForm({ ...questionForm, options: [...questionForm.options, ''] })}><Plus size={13} aria-hidden="true" /> Ajouter une proposition</button>
                )}
              </div>
            ) : (
              <div className="ad-field">
                <span>Bonne réponse</span>
                <div className="lms-question-option">
                  {['Vrai', 'Faux'].map((option, index) => (
                    <label key={option} className="lms-check"><input type="radio" name="correct-answer" checked={questionForm.correctIndex === index} onChange={() => setQuestionForm({ ...questionForm, correctIndex: index })} /> {option}</label>
                  ))}
                </div>
              </div>
            )}
            <label className="ad-field"><span>Explication (facultative)</span><textarea className="ad-textarea" rows={2} maxLength={1000} value={questionForm.explanation} onChange={(event) => setQuestionForm({ ...questionForm, explanation: event.target.value })} /></label>
            <div className="ad-actions">
              <button type="button" className="ad-btn ad-btn--primary" onClick={() => { void saveQuestion() }} disabled={busy}><Save size={14} aria-hidden="true" /> Enregistrer la question</button>
              <button type="button" className="ad-btn ad-btn--ghost" onClick={() => setQuestionForm(null)} disabled={busy}>Annuler</button>
            </div>
          </div>
        </AdminModal>
      )}

      <ConfirmDialog
        open={confirmDelete !== null}
        title={confirmDelete?.title ?? ''}
        description={confirmDelete?.description ?? ''}
        confirmLabel="Confirmer"
        tone="danger"
        busy={busy}
        onConfirm={() => {
          if (!confirmDelete) return
          const action = confirmDelete.action
          setConfirmDelete(null)
          void action()
        }}
        onCancel={() => setConfirmDelete(null)}
      />
    </div>
  )
}
