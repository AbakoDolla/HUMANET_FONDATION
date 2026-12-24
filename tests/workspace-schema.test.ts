import { describe, expect, it } from 'vitest'

import { saveCommandSchema, sciDiCommandSchema, sciDiWorkspaceSchema, workspaceCommandSchema } from '../src/lib/workspace-schema.ts'

describe('workspace command validation', () => {
  it('accepts a project with an optional category and objectives', () => {
    expect(workspaceCommandSchema.safeParse({
      kind: 'project-create', title: '  Projet  ', category: '', description: 'Description', objectives: '',
    })).toMatchObject({ success: true, data: { title: 'Projet' } })
  })

  describe('SAVE command validation', () => {
    const exerciseId = '10000000-0000-4000-8000-000000000001'

    it('accepts exercises, aptitude tests, answers and qualitative evaluations', () => {
      for (const exerciseType of ['exercice', 'test']) {
        expect(saveCommandSchema.safeParse({
          kind: 'save-exercise-publish', exerciseType, title: '  Titre  ', instructions: 'Première ligne\nDeuxième ligne',
        })).toMatchObject({ success: true, data: { title: 'Titre' } })
      }
      expect(saveCommandSchema.safeParse({
        kind: 'save-submission-create', exerciseId, answer: 'Ma réponse',
      }).success).toBe(true)
      expect(saveCommandSchema.safeParse({
        kind: 'save-evaluation-create', submissionId: exerciseId, feedback: 'Appréciation',
      }).success).toBe(true)
    })

    describe('SCI-DI command validation', () => {
      const exerciseId = '10000000-0000-4000-8000-000000000001'

      it('accepts an application exercise, withdrawal, response and qualitative feedback', () => {
        expect(sciDiCommandSchema.safeParse({
          kind: 'sci-di-exercise-publish', title: '  Titre  ', instructions: 'Première ligne\nDeuxième ligne',
        })).toMatchObject({ success: true, data: { title: 'Titre' } })
        expect(sciDiCommandSchema.safeParse({ kind: 'sci-di-exercise-withdraw', exerciseId }).success).toBe(true)
        expect(sciDiCommandSchema.safeParse({ kind: 'sci-di-submission-create', exerciseId, answer: 'Ma réponse' }).success).toBe(true)
        expect(sciDiCommandSchema.safeParse({ kind: 'sci-di-evaluation-create', submissionId: exerciseId, feedback: 'Appréciation' }).success).toBe(true)
      })

      it('rejects forged identities, scores, SAVE types, invalid text and invalid identifiers', () => {
        for (const command of [
          { kind: 'sci-di-exercise-publish', title: 'Titre', instructions: 'Consigne', exerciseType: 'test' },
          { kind: 'sci-di-submission-create', exerciseId, answer: 'Réponse', ownerId: exerciseId },
          { kind: 'sci-di-evaluation-create', submissionId: exerciseId, feedback: 'Texte', evaluatorId: exerciseId },
          { kind: 'sci-di-evaluation-create', submissionId: exerciseId, feedback: 'Texte', credit: 100 },
          { kind: 'sci-di-submission-create', exerciseId, answer: ' \n ' },
          { kind: 'sci-di-submission-create', exerciseId, answer: 'a'.repeat(2001) },
          { kind: 'sci-di-evaluation-create', submissionId: exerciseId, feedback: 'Texte\u0000' },
          { kind: 'sci-di-exercise-withdraw', exerciseId: 'invalid' },
          { kind: 'save-exercise-withdraw', exerciseId },
        ]) expect(sciDiCommandSchema.safeParse(command).success).toBe(false)
      })

      it('rejects a SAVE aptitude test in a SCI-DI snapshot', () => {
        const exercise = {
          id: exerciseId, exerciseType: 'test', title: 'Titre', instructions: 'Consigne',
          publishedAt: '2026-01-01T10:00:00Z', withdrawnAt: null,
        }
        expect(sciDiWorkspaceSchema.safeParse({
          exercises: [exercise], submissions: [], managedExercises: [], managedSubmissions: [],
        }).success).toBe(false)
      })
    })

    it('rejects spoofed identities, unsupported types, empty text, controls and excessive lengths', () => {
      expect(saveCommandSchema.safeParse({
        kind: 'save-submission-create', exerciseId, answer: 'Réponse', ownerId: exerciseId,
      }).success).toBe(false)
      expect(saveCommandSchema.safeParse({
        kind: 'save-evaluation-create', submissionId: exerciseId, feedback: 'Texte', evaluatorId: exerciseId,
      }).success).toBe(false)
      expect(saveCommandSchema.safeParse({
        kind: 'save-evaluation-create', submissionId: exerciseId, feedback: 'Texte', credit: 100,
      }).success).toBe(false)
      expect(saveCommandSchema.safeParse({
        kind: 'save-exercise-publish', exerciseType: 'quiz', title: 'Titre', instructions: 'Consigne',
      }).success).toBe(false)
      expect(saveCommandSchema.safeParse({
        kind: 'save-submission-create', exerciseId, answer: ' \n ',
      }).success).toBe(false)
      expect(saveCommandSchema.safeParse({
        kind: 'save-evaluation-create', submissionId: exerciseId, feedback: 'Texte\u0000',
      }).success).toBe(false)
      expect(saveCommandSchema.safeParse({
        kind: 'save-submission-create', exerciseId, answer: 'a'.repeat(2001),
      }).success).toBe(false)
    })
  })

  it('rejects unexpected ownership fields, unsafe controls and invalid dates', () => {
    expect(workspaceCommandSchema.safeParse({
      kind: 'project-create', owner: 'another-user', title: 'Projet', category: '', description: 'Description', objectives: '',
    }).success).toBe(false)
    expect(workspaceCommandSchema.safeParse({
      kind: 'announcement-publish', title: 'Titre', body: 'Texte\u0000',
    }).success).toBe(false)
    expect(workspaceCommandSchema.safeParse({
      kind: 'task-create', projectId: '10000000-0000-4000-8000-000000000001', title: 'Tâche', dueDate: '2027-02-30',
    }).success).toBe(false)
  })

  it('does not expose financial or telecommunications access or validate the financial stage', () => {
    const userId = '10000000-0000-4000-8000-000000000001'
    expect(workspaceCommandSchema.safeParse({ kind: 'access-change', userId, portal: 'lifebank', granted: true }).success).toBe(false)
    expect(workspaceCommandSchema.safeParse({ kind: 'access-change', userId, portal: 'htel', granted: true }).success).toBe(false)
    expect(workspaceCommandSchema.safeParse({ kind: 'stage-change', userId, stage: 12, validated: true }).success).toBe(false)
  })
})
