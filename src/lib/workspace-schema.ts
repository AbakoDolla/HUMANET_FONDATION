import { z } from 'zod'

const noControls = (value: string) => [...value].every((character) => {
  const code = character.charCodeAt(0)
  return code >= 32 && code !== 127
})
const noUnsafeControls = (value: string) => [...value].every((character) => {
  const code = character.charCodeAt(0)
  return code === 9 || code === 10 || code === 13 || (code >= 32 && code !== 127)
})
const heading = (max: number) => z.string().trim().min(1).max(max).refine(noControls)
const paragraph = (max: number) => z.string().trim().min(1).max(max).refine(noUnsafeControls)
const optionalText = (max: number, multiline = false) => z.string().trim().max(max)
  .refine(multiline ? noUnsafeControls : noControls)
const id = z.uuid()
const portal = z.enum(['save', 'sci-di', 'copro-ai'])
const resourcePortal = z.enum(['save', 'sci-di'])
const status = z.enum(['soumise', 'en_cours', 'acceptee', 'refusee'])
const projectFields = {
  title: heading(120),
  category: optionalText(80),
  description: paragraph(1000),
  objectives: optionalText(500, true),
}

export const workspaceCommandSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('project-create'), ...projectFields }),
  z.strictObject({ kind: z.literal('project-update'), projectId: id, ...projectFields }),
  z.strictObject({ kind: z.literal('task-create'), projectId: id, title: heading(160), dueDate: z.iso.date().nullable() }),
  z.strictObject({ kind: z.literal('task-toggle'), taskId: id, completed: z.boolean() }),
  z.strictObject({ kind: z.literal('application-status'), userId: id, status }),
  z.strictObject({ kind: z.literal('access-change'), userId: id, portal, granted: z.boolean() }),
  z.strictObject({ kind: z.literal('stage-change'), userId: id, stage: z.number().int().min(1).max(11), validated: z.boolean() }),
  z.strictObject({ kind: z.literal('resource-publish'), portal: resourcePortal, title: heading(160), body: paragraph(1500) }),
  z.strictObject({ kind: z.literal('resource-withdraw'), resourceId: id }),
  z.strictObject({ kind: z.literal('announcement-publish'), title: heading(160), body: paragraph(1500) }),
  z.strictObject({ kind: z.literal('announcement-withdraw'), announcementId: id }),
])

export type WorkspaceCommand = z.infer<typeof workspaceCommandSchema>
export type WorkspacePortal = z.infer<typeof portal>

const exerciseType = z.enum(['exercice', 'test'])
const exerciseFields = { title: heading(160), instructions: paragraph(1500) }
const submissionFields = { exerciseId: id, answer: paragraph(2000) }
const evaluationFields = { submissionId: id, feedback: paragraph(1500) }

export const saveCommandSchema = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('save-exercise-publish'),
    exerciseType,
    ...exerciseFields,
  }),
  z.strictObject({ kind: z.literal('save-exercise-withdraw'), exerciseId: id }),
  z.strictObject({ kind: z.literal('save-submission-create'), ...submissionFields }),
  z.strictObject({ kind: z.literal('save-evaluation-create'), ...evaluationFields }),
])

export const sciDiCommandSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('sci-di-exercise-publish'), ...exerciseFields }),
  z.strictObject({ kind: z.literal('sci-di-exercise-withdraw'), exerciseId: id }),
  z.strictObject({ kind: z.literal('sci-di-submission-create'), ...submissionFields }),
  z.strictObject({ kind: z.literal('sci-di-evaluation-create'), ...evaluationFields }),
])

export type SaveCommand = z.infer<typeof saveCommandSchema>
export type SciDiCommand = z.infer<typeof sciDiCommandSchema>
export type LearningCommand = SaveCommand | SciDiCommand
export type LearningPortal = z.infer<typeof resourcePortal>

export const savePermissionsSchema = z.object({
  canLearn: z.boolean(),
  canManage: z.boolean(),
})

const saveExercise = z.object({
  id,
  exerciseType,
  title: z.string(),
  instructions: z.string(),
  publishedAt: z.string(),
  withdrawnAt: z.string().nullable(),
})

const saveSubmission = z.object({
  id,
  exerciseId: id,
  answer: z.string(),
  submittedAt: z.string(),
  evaluations: z.array(z.object({
    id,
    feedback: z.string(),
    evaluatedAt: z.string(),
  })),
})

export const saveWorkspaceSchema = z.object({
  exercises: z.array(saveExercise),
  submissions: z.array(saveSubmission),
  managedExercises: z.array(saveExercise),
  managedSubmissions: z.array(saveSubmission.extend({
    humanetId: z.string(),
    firstName: z.string(),
    lastName: z.string(),
  })),
})

const sciDiExercise = saveExercise.extend({ exerciseType: z.literal('exercice') })
export const sciDiWorkspaceSchema = saveWorkspaceSchema.extend({
  exercises: z.array(sciDiExercise),
  managedExercises: z.array(sciDiExercise),
})

export type SaveWorkspace = z.infer<typeof saveWorkspaceSchema>

const task = z.object({
  id,
  title: z.string(),
  dueDate: z.iso.date().nullable(),
  completed: z.boolean(),
})

const publication = z.object({
  id,
  title: z.string(),
  body: z.string(),
  publishedAt: z.string(),
})

export const workspaceSchema = z.object({
  permissions: z.array(z.enum(['programme', 'communication'])),
  access: z.array(portal),
  stages: z.array(z.number().int().min(1).max(11)),
  projects: z.array(z.object({
    id,
    title: z.string(),
    category: z.string(),
    description: z.string(),
    objectives: z.string(),
    createdAt: z.string(),
    updatedAt: z.string(),
    tasks: z.array(task),
  })),
  resources: z.array(publication.extend({ portal: resourcePortal })),
  announcements: z.array(publication),
  applications: z.array(z.object({
    userId: id,
    humanetId: z.string(),
    firstName: z.string(),
    lastName: z.string(),
    email: z.email(),
    birthDate: z.iso.date(),
    country: z.string(),
    city: z.string(),
    phone: z.string(),
    status,
    submittedAt: z.string(),
    access: z.array(portal),
    stages: z.array(z.number().int().min(1).max(11)),
  })),
  managedProjects: z.array(z.object({
    id,
    title: z.string(),
    humanetId: z.string(),
    firstName: z.string(),
    lastName: z.string(),
    updatedAt: z.string(),
  })),
})

export type Workspace = z.infer<typeof workspaceSchema>
