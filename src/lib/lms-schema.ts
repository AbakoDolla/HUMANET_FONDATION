import { z } from 'zod'

const uuid = z.uuid()
const timestamp = z.string()
const nullableTimestamp = z.string().nullable()
const lmsLevel = z.enum(['debutant', 'intermediaire', 'avance'])
const lmsAccessMode = z.enum(['all', 'restricted', 'save', 'sci-di'])
const lmsCourseStatus = z.enum(['draft', 'published', 'archived'])
const lmsAssetKind = z.enum(['video', 'pdf', 'image'])
const lmsLessonKind = z.enum(['video', 'text', 'pdf'])
const lmsQuestionType = z.enum(['single', 'truefalse'])

export const lmsLevelLabels: Record<z.infer<typeof lmsLevel>, string> = {
  debutant: 'Débutant',
  intermediaire: 'Intermédiaire',
  avance: 'Avancé',
}

export const lmsAccessLabels: Record<z.infer<typeof lmsAccessMode>, string> = {
  all: 'Tous les membres actifs',
  restricted: 'Membres autorisés uniquement',
  save: 'Membres ayant accès à SAVE',
  'sci-di': 'Membres ayant accès à SCI-DI',
}

export const lmsStatusLabels: Record<z.infer<typeof lmsCourseStatus>, string> = {
  draft: 'Brouillon',
  published: 'Publiée',
  archived: 'Archivée',
}

export const lmsAssetSchema = z.object({
  id: uuid,
  url: z.string(),
  originalName: z.string(),
  mime: z.string(),
  kind: lmsAssetKind,
  sizeBytes: z.number().int().nonnegative(),
  durationSeconds: z.number().int().nullable(),
  createdAt: timestamp,
})

export type LmsAsset = z.infer<typeof lmsAssetSchema>

export const lmsAdminModuleSchema = z.object({
  id: uuid,
  title: z.string(),
  description: z.string(),
  position: z.number().int().nonnegative(),
  published: z.boolean(),
  lessons: z.array(z.object({
    id: uuid,
    title: z.string(),
    description: z.string(),
    kind: lmsLessonKind,
    contentMd: z.string(),
    durationSeconds: z.number().int().nonnegative(),
    position: z.number().int().nonnegative(),
    published: z.boolean(),
    prerequisiteLessonId: uuid.nullable(),
    asset: lmsAssetSchema.nullable(),
  })),
})

export type LmsAdminModule = z.infer<typeof lmsAdminModuleSchema>

export const lmsQuestionSchema = z.object({
  id: uuid,
  questionType: lmsQuestionType,
  prompt: z.string(),
  options: z.array(z.string()),
  correctIndex: z.number().int().nonnegative(),
  explanation: z.string(),
  position: z.number().int().nonnegative(),
})

export type LmsQuestion = z.infer<typeof lmsQuestionSchema>

export const lmsAdminCourseSchema = z.object({
  id: uuid,
  title: z.string(),
  description: z.string(),
  objectives: z.string(),
  category: z.string(),
  level: lmsLevel,
  estimatedMinutes: z.number().int().nonnegative(),
  instructor: z.string(),
  accessMode: lmsAccessMode,
  status: lmsCourseStatus,
  createdAt: timestamp,
  updatedAt: timestamp,
  publishedAt: nullableTimestamp,
  archivedAt: nullableTimestamp,
  quizEnabled: z.boolean(),
  quizPassScore: z.number().int().min(0).max(100),
  quizMaxAttempts: z.number().int().min(1).max(20),
  cover: lmsAssetSchema.nullable(),
  memberIds: z.array(uuid),
  modules: z.array(lmsAdminModuleSchema),
  questions: z.array(lmsQuestionSchema),
  stats: z.object({
    enrolledCount: z.number().int().nonnegative(),
    completedCount: z.number().int().nonnegative(),
    attemptsCount: z.number().int().nonnegative(),
    averageScore: z.number().int(),
    certificatesCount: z.number().int().nonnegative(),
    lessonsViewed: z.number().int().nonnegative(),
  }),
})

export type LmsAdminCourse = z.infer<typeof lmsAdminCourseSchema>

export const lmsAdminSnapshotSchema = z.object({
  generatedAt: timestamp,
  courses: z.array(lmsAdminCourseSchema),
  assets: z.array(lmsAssetSchema.extend({
    usage: z.array(z.object({
      courseId: uuid,
      courseTitle: z.string(),
      lessonId: uuid.nullable(),
      lessonTitle: z.string().nullable(),
    })),
  })),
  members: z.array(z.object({
    id: uuid,
    humanetId: z.string(),
    firstName: z.string(),
    lastName: z.string(),
  })),
  stats: z.object({
    coursesTotal: z.number().int().nonnegative(),
    coursesPublished: z.number().int().nonnegative(),
    coursesDraft: z.number().int().nonnegative(),
    coursesArchived: z.number().int().nonnegative(),
    enrollmentsTotal: z.number().int().nonnegative(),
    completionRate: z.number().int(),
    attemptsTotal: z.number().int().nonnegative(),
    averageScore: z.number().int(),
    certificatesTotal: z.number().int().nonnegative(),
    lessonsViewed: z.number().int().nonnegative(),
    learnersNotCompleted: z.number().int().nonnegative(),
    popularCourses: z.array(z.object({
      id: uuid,
      title: z.string(),
      enrolledCount: z.number().int().nonnegative(),
      completedCount: z.number().int().nonnegative(),
    })),
  }),
})

export type LmsAdminSnapshot = z.infer<typeof lmsAdminSnapshotSchema>

export const lmsMemberLessonSchema = z.object({
  id: uuid,
  title: z.string(),
  description: z.string(),
  kind: lmsLessonKind,
  contentMd: z.string(),
  durationSeconds: z.number().int().nonnegative(),
  position: z.number().int().nonnegative(),
  prerequisiteLessonId: uuid.nullable(),
  completed: z.boolean(),
  positionSeconds: z.number().int().nonnegative(),
  asset: lmsAssetSchema.nullable(),
})

export type LmsMemberLesson = z.infer<typeof lmsMemberLessonSchema>

export const lmsMemberCourseSchema = z.object({
  id: uuid,
  title: z.string(),
  description: z.string(),
  objectives: z.string(),
  category: z.string(),
  level: lmsLevel,
  estimatedMinutes: z.number().int().nonnegative(),
  instructor: z.string(),
  cover: lmsAssetSchema.nullable(),
  publishedAt: nullableTimestamp,
  enrolled: z.boolean(),
  enrolledAt: nullableTimestamp,
  completedAt: nullableTimestamp,
  lastAccessedAt: nullableTimestamp,
  totalLessons: z.number().int().nonnegative(),
  completedLessons: z.number().int().nonnegative(),
  totalModules: z.number().int().nonnegative(),
  completedModules: z.number().int().nonnegative(),
  progressPercent: z.number().int().min(0).max(100),
  modules: z.array(z.object({
    id: uuid,
    title: z.string(),
    description: z.string(),
    position: z.number().int().nonnegative(),
    completed: z.boolean(),
    lessons: z.array(lmsMemberLessonSchema),
  })),
  images: z.array(lmsAssetSchema),
  quiz: z.object({
    enabled: z.boolean(),
    passScore: z.number().int().min(0).max(100),
    maxAttempts: z.number().int().min(1).max(20),
    attemptsUsed: z.number().int().nonnegative(),
    bestScore: z.number().int().nullable(),
    passed: z.boolean(),
    questions: z.array(z.object({
      id: uuid,
      questionType: lmsQuestionType,
      prompt: z.string(),
      options: z.array(z.string()),
      position: z.number().int().nonnegative(),
    })),
  }),
  certificate: z.object({
    code: z.string(),
    issuedAt: timestamp,
  }).nullable(),
})

export type LmsMemberCourse = z.infer<typeof lmsMemberCourseSchema>

export const lmsMemberSnapshotSchema = z.object({
  generatedAt: timestamp,
  courses: z.array(lmsMemberCourseSchema),
})

export type LmsMemberSnapshot = z.infer<typeof lmsMemberSnapshotSchema>

const shortText = (max: number) => z.string().trim().max(max)
const requiredText = (max: number) => z.string().trim().min(1).max(max)

export const lmsAdminCommandSchema = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('course-save'),
    courseId: uuid.nullable(),
    title: requiredText(160),
    description: shortText(4000),
    objectives: shortText(4000),
    category: shortText(80),
    level: lmsLevel,
    estimatedMinutes: z.number().int().min(0).max(100000),
    instructor: shortText(160),
    accessMode: lmsAccessMode,
    memberIds: z.array(uuid).max(500),
    coverAssetId: uuid.nullable(),
    quizEnabled: z.boolean(),
    quizPassScore: z.number().int().min(0).max(100),
    quizMaxAttempts: z.number().int().min(1).max(20),
  }),
  z.strictObject({ kind: z.literal('course-status'), courseId: uuid, status: lmsCourseStatus }),
  z.strictObject({ kind: z.literal('course-duplicate'), courseId: uuid }),
  z.strictObject({ kind: z.literal('course-delete'), courseId: uuid }),
  z.strictObject({
    kind: z.literal('module-save'),
    moduleId: uuid.nullable(),
    courseId: uuid,
    title: requiredText(160),
    description: shortText(2000),
    published: z.boolean(),
  }),
  z.strictObject({ kind: z.literal('module-delete'), moduleId: uuid }),
  z.strictObject({ kind: z.literal('module-move'), moduleId: uuid, direction: z.enum(['up', 'down']) }),
  z.strictObject({
    kind: z.literal('lesson-save'),
    lessonId: uuid.nullable(),
    moduleId: uuid,
    title: requiredText(160),
    description: shortText(2000),
    lessonKind: lmsLessonKind,
    contentMd: shortText(60000),
    assetId: uuid.nullable(),
    durationSeconds: z.number().int().min(0).max(86400),
    published: z.boolean(),
    prerequisiteLessonId: uuid.nullable(),
  }),
  z.strictObject({ kind: z.literal('lesson-delete'), lessonId: uuid }),
  z.strictObject({ kind: z.literal('lesson-publish'), lessonId: uuid, published: z.boolean() }),
  z.strictObject({ kind: z.literal('lessons-reorder'), moduleId: uuid, lessonIds: z.array(uuid).min(1).max(500) }),
  z.strictObject({ kind: z.literal('asset-delete'), assetId: uuid }),
  z.strictObject({
    kind: z.literal('question-save'),
    questionId: uuid.nullable(),
    courseId: uuid,
    questionType: lmsQuestionType,
    prompt: requiredText(1000),
    options: z.array(z.string().trim().min(1).max(300)).min(2).max(6),
    correctIndex: z.number().int().min(0).max(5),
    explanation: shortText(1000),
  }),
  z.strictObject({ kind: z.literal('question-delete'), questionId: uuid }),
])

export type LmsAdminCommand = z.infer<typeof lmsAdminCommandSchema>

export const lmsMemberCommandSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('lms-enroll'), courseId: uuid }),
  z.strictObject({
    kind: z.literal('lms-lesson-progress'),
    courseId: uuid,
    lessonId: uuid,
    positionSeconds: z.number().int().min(0).max(864000),
    completed: z.boolean(),
  }),
  z.strictObject({
    kind: z.literal('lms-quiz-submit'),
    courseId: uuid,
    answers: z.array(z.object({ questionId: uuid, selectedIndex: z.number().int().min(0).max(5) })).min(1).max(100),
  }),
])

export type LmsMemberCommand = z.infer<typeof lmsMemberCommandSchema>

export const lmsQuizResultSchema = z.object({
  score: z.number().int().min(0).max(100),
  passed: z.boolean(),
  correctCount: z.number().int().nonnegative(),
  totalQuestions: z.number().int().positive(),
  attemptsUsed: z.number().int().positive(),
  passScore: z.number().int().min(0).max(100),
  certificate: z.object({ code: z.string(), issuedAt: timestamp }).nullable(),
})

export type LmsQuizResult = z.infer<typeof lmsQuizResultSchema>
