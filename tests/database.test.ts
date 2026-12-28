import { createHmac, randomBytes } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'

import { PGlite } from '@electric-sql/pglite'
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { networkSnapshotSchema } from '../src/lib/network-schema.ts'
import { saveWorkspaceSchema, sciDiWorkspaceSchema, type Workspace } from '../src/lib/workspace-schema.ts'
import { createPortalHandler } from '../server/portal.ts'

const userA = '10000000-0000-4000-8000-000000000001'
const userB = '20000000-0000-4000-8000-000000000002'
const admin = '30000000-0000-4000-8000-000000000003'
const communicator = '40000000-0000-4000-8000-000000000004'
const secret = '01'.repeat(32)
const metadata = {
  firstName: 'Alex',
  lastName: 'Exemple',
  birthDate: '1995-02-14',
  country: 'Sénégal',
  city: 'Dakar',
  phone: '+221 77 123 45 67',
  acceptedTerms: true,
  termsVersion: 'cgu-1',
  privacyVersion: 'privacy-1',
}

let db: PGlite
let saveBeforeUpgrade: Awaited<ReturnType<typeof saveSnapshot>>
let saveAfterUpgrade: Awaited<ReturnType<typeof saveSnapshot>>

async function openPortal() {
  await db.exec(`
    update private.portal_settings
    set is_open = true,
        terms_url = 'https://example.test/conditions',
        privacy_url = 'https://example.test/confidentialite',
        terms_version = 'cgu-1',
        privacy_version = 'privacy-1',
        signing_secret = decode('${secret}', 'hex')
    where singleton;
  `)
}

async function createUser(id: string, values = metadata) {
  const address = `${id}@example.test`
  const proof = signedProof('signup', address, values)
  await db.query(
    'insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3::jsonb)',
    [id, address, JSON.stringify({
      registrationPayload: proof.payload,
      registrationSignature: proof.signature,
    })],
  )
}

function signedProof(operation: string, identity: string, values: object = {}) {
  const payload = JSON.stringify({
    ...values, operation, identity,
    issuedAt: Math.floor(Date.now() / 1000),
    nonce: randomBytes(16).toString('hex'),
  })
  return {
    payload,
    signature: createHmac('sha256', Buffer.from(secret, 'hex')).update(payload).digest('hex'),
  }
}

async function submit(userId: string) {
  const proof = signedProof('application', userId)
  await db.query('select public.portal_submit_application($1, $2)', [proof.payload, proof.signature])
}

async function workspaceSnapshot(userId: string) {
  const proof = signedProof('workspace-read', userId)
  const result = await db.query<{ snapshot: Workspace }>(
    'select public.portal_workspace_snapshot($1, $2) as snapshot', [proof.payload, proof.signature],
  )
  return result.rows[0].snapshot
}

async function workspaceCommand(userId: string, operation: string, values: object = {}) {
  const proof = signedProof(operation, userId, values)
  await db.query('select public.portal_workspace_command($1, $2)', [proof.payload, proof.signature])
}

async function savePermissions(userId: string) {
  const proof = signedProof('save-permissions', userId)
  const result = await db.query<{ permissions: { canLearn: boolean; canManage: boolean } }>(
    'select public.portal_save_permissions($1, $2) as permissions', [proof.payload, proof.signature],
  )
  return result.rows[0].permissions
}

async function saveSnapshot(userId: string) {
  const proof = signedProof('save-read', userId)
  const result = await db.query<{ snapshot: unknown }>(
    'select public.portal_save_snapshot($1, $2) as snapshot', [proof.payload, proof.signature],
  )
  return saveWorkspaceSchema.parse(result.rows[0].snapshot)
}

async function saveCommand(userId: string, operation: string, values: object = {}) {
  const proof = signedProof(operation, userId, values)
  await db.query('select public.portal_save_command($1, $2)', [proof.payload, proof.signature])
}

async function sciDiPermissions(userId: string) {
  const proof = signedProof('sci-di-permissions', userId)
  const result = await db.query<{ permissions: { canLearn: boolean; canManage: boolean } }>(
    'select public.portal_scidi_permissions($1, $2) as permissions', [proof.payload, proof.signature],
  )
  return result.rows[0].permissions
}

async function sciDiSnapshot(userId: string) {
  const proof = signedProof('sci-di-read', userId)
  const result = await db.query<{ snapshot: unknown }>(
    'select public.portal_scidi_snapshot($1, $2) as snapshot', [proof.payload, proof.signature],
  )
  return sciDiWorkspaceSchema.parse(result.rows[0].snapshot)
}

async function sciDiCommand(userId: string, operation: string, values: object = {}) {
  const proof = signedProof(operation, userId, values)
  await db.query('select public.portal_scidi_command($1, $2)', [proof.payload, proof.signature])
}

async function asUser(id: string) {
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [id])
  await db.exec('set role authenticated')
}

beforeAll(async () => {
  db = new PGlite({ extensions: { pgcrypto } })
  await db.exec(`
    create role anon nologin;
    create role authenticated nologin;
    create schema auth;
    create table auth.users (
      id uuid primary key,
      email text,
      email_confirmed_at timestamptz,
      raw_user_meta_data jsonb
    );
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
    $$;
    grant usage on schema auth to anon, authenticated;
    grant execute on function auth.uid() to anon, authenticated;
  `)
  const migration = await readFile(new URL('../supabase/migrations/20261116000000_member_portal.sql', import.meta.url), 'utf8')
  await db.exec(migration)
  const workspaceMigration = await readFile(new URL('../supabase/migrations/20261119000000_workspace.sql', import.meta.url), 'utf8')
  await db.exec(workspaceMigration)
  const saveMigration = await readFile(new URL('../supabase/migrations/20261122000000_save_evaluations.sql', import.meta.url), 'utf8')
  await db.exec(saveMigration)
  await openPortal()
  await createUser(userA)
  await db.query('update auth.users set email_confirmed_at = now() where id = $1', [userA])
  await db.query("insert into private.workspace_access (user_id, portal) values ($1, 'save')", [userA])
  const exercise = await db.query<{ id: string }>(`
    insert into private.save_exercises (exercise_type, title, instructions)
    values ('test', 'Exercice existant', 'Consigne existante') returning id
  `)
  const submission = await db.query<{ id: string }>(`
    insert into private.save_submissions (exercise_id, owner_id, answer)
    values ($1, $2, 'Réponse existante') returning id
  `, [exercise.rows[0].id, userA])
  await db.query(
    "insert into private.save_evaluations (submission_id, feedback) values ($1, 'Appréciation existante')",
    [submission.rows[0].id],
  )
  await asUser(userA)
  saveBeforeUpgrade = await saveSnapshot(userA)
  await expect(saveCommand(userA, 'save-exercise-publish', {
    exerciseType: 'test', title: 'Titre', instructions: 'Consigne',
  })).rejects.toThrow('SAVE management is not authorized')
  await db.exec('reset role')
  const sciDiMigration = await readFile(new URL('../supabase/migrations/20261122010000_scidi_evaluations.sql', import.meta.url), 'utf8')
  await db.exec(sciDiMigration)
  const networkMigration = await readFile(new URL('../supabase/migrations/20261123000000_network_badges.sql', import.meta.url), 'utf8')
  await db.exec(networkMigration)
  await asUser(userA)
  saveAfterUpgrade = await saveSnapshot(userA)
  await expect(saveCommand(userA, 'save-exercise-publish', {
    exerciseType: 'test', title: 'Titre', instructions: 'Consigne',
  })).rejects.toThrow('SAVE management is not authorized')
  await db.exec('reset role')
}, 120_000)

beforeEach(async () => {
  await db.exec(`
    reset role;
    truncate auth.users, public.member_profiles, public.pdhf_applications,
      private.member_consents, private.portal_proof_uses, private.application_status_history restart identity cascade;
    update private.portal_settings
    set is_open = false, terms_url = null, privacy_url = null,
        terms_version = null, privacy_version = null, signing_secret = null
    where singleton;
  `)
})

describe('PostgreSQL workspace safeguards', () => {
  it('requires explicit staff and portal permissions, isolates projects, and records changes', async () => {
    await openPortal()
    await createUser(userA)
    await createUser(userB)
    await createUser(admin)
    await db.exec('update auth.users set email_confirmed_at = now()')
    await asUser(userA)
    await submit(userA)
    await expect(workspaceCommand(userA, 'project-create', {
      title: 'Projet A', category: '', description: 'Description', objectives: '',
    })).rejects.toThrow('not authorized')
    await expect(workspaceCommand(userA, 'application-status', {
      userId: userA, status: 'acceptee',
    })).rejects.toThrow('not authorized')
    await expect(db.query('select * from private.workspace_permissions')).rejects.toThrow()
    await db.exec('reset role')

    await asUser(userB)
    await submit(userB)
    await db.exec('reset role')
    await db.query("insert into private.workspace_permissions (user_id, permission) values ($1, 'programme'), ($1, 'communication')", [admin])
    await asUser(admin)
    const initial = await workspaceSnapshot(admin)
    expect(initial.applications).toHaveLength(2)
    expect(initial.resources).toEqual([])
    expect(initial.announcements).toEqual([])
    for (const portal of ['save', 'sci-di', 'copro-ai']) {
      await workspaceCommand(admin, 'access-change', { userId: userA, portal, granted: true })
    }
    await workspaceCommand(admin, 'access-change', { userId: userB, portal: 'copro-ai', granted: true })
    await expect(workspaceCommand(admin, 'access-change', { userId: userA, portal: 'lifebank', granted: true }))
      .rejects.toThrow('Invalid portal access')
    await workspaceCommand(admin, 'application-status', { userId: userA, status: 'acceptee' })
    await workspaceCommand(admin, 'stage-change', { userId: userA, stage: 4, validated: true })
    await expect(workspaceCommand(admin, 'stage-change', { userId: userA, stage: 12, validated: true }))
      .rejects.toThrow('Invalid programme stage')
    await workspaceCommand(admin, 'resource-publish', { portal: 'save', title: 'Cours', body: 'Contenu validé' })
    await workspaceCommand(admin, 'resource-publish', { portal: 'sci-di', title: 'Recherche', body: 'Contenu validé' })
    await workspaceCommand(admin, 'announcement-publish', { title: 'Annonce', body: 'Message validé' })
    await db.exec('reset role')

    await asUser(userA)
    const member = await workspaceSnapshot(userA)
    expect(member.access).toEqual(['copro-ai', 'save', 'sci-di'])
    expect(member.stages).toEqual([4])
    expect(member.resources).toHaveLength(2)
    expect(member.announcements).toHaveLength(1)
    expect(member.applications).toEqual([])
    await workspaceCommand(userA, 'project-create', {
      title: 'Projet A', category: 'Recherche', description: 'Description', objectives: 'Objectifs',
    })
    const project = (await workspaceSnapshot(userA)).projects[0]
    await workspaceCommand(userA, 'task-create', {
      projectId: project.id, title: 'Préparer', dueDate: '2027-01-01',
    })
    const task = (await workspaceSnapshot(userA)).projects[0].tasks[0]
    await workspaceCommand(userA, 'task-toggle', { taskId: task.id, completed: true })
    expect((await workspaceSnapshot(userA)).projects[0].tasks[0].completed).toBe(true)
    await db.exec('reset role')

    await asUser(userB)
    const otherMember = await workspaceSnapshot(userB)
    expect(otherMember.projects).toEqual([])
    expect(otherMember.resources).toEqual([])
    expect(otherMember.announcements).toHaveLength(1)
    await expect(workspaceCommand(userB, 'project-update', {
      projectId: project.id, title: 'Autre', category: '', description: 'Autre', objectives: '',
    })).rejects.toThrow('not available')
    await expect(workspaceCommand(userB, 'task-toggle', { taskId: task.id, completed: false }))
      .rejects.toThrow('not available')
    await db.exec('reset role')

    await asUser(admin)
    const adminView = await workspaceSnapshot(admin)
    expect(adminView.applications.find((application) => application.userId === userA))
      .toMatchObject({ status: 'acceptee', stages: [4] })
    expect(adminView.managedProjects).toHaveLength(1)
    await workspaceCommand(admin, 'resource-withdraw', { resourceId: adminView.resources[0].id })
    await workspaceCommand(admin, 'announcement-withdraw', { announcementId: adminView.announcements[0].id })
    await workspaceCommand(admin, 'access-change', { userId: userA, portal: 'copro-ai', granted: false })
    await db.exec('reset role')

    await asUser(userA)
    const revoked = await workspaceSnapshot(userA)
    expect(revoked.projects).toEqual([])
    expect(revoked.resources).toHaveLength(1)
    expect(revoked.announcements).toEqual([])
    await expect(workspaceCommand(userA, 'task-toggle', { taskId: task.id, completed: false }))
      .rejects.toThrow('not authorized')
    await db.exec('reset role')
    const audit = await db.query<{ action: string; details: Record<string, unknown> }>(
      'select action, details from private.workspace_audit order by id',
    )
    expect(audit.rows).toContainEqual({ action: 'stage-change', details: { stage: 4, validated: true } })
    expect(audit.rows).toContainEqual({ action: 'access-change', details: { portal: 'copro-ai', granted: false } })
    expect(audit.rows).toContainEqual({ action: 'task-toggle', details: { completed: true } })
  })

  it('rejects direct, replayed, closed and outdated-consent workspace requests', async () => {
    await openPortal()
    await createUser(userA)
    await db.query('update auth.users set email_confirmed_at = now() where id = $1', [userA])
    await asUser(userA)
    const proof = signedProof('workspace-read', userA)
    await expect(db.query('select public.portal_workspace_snapshot($1, $2)', [proof.payload, '00'.repeat(32)]))
      .rejects.toThrow('not authorized')
    await db.query('select public.portal_workspace_snapshot($1, $2)', [proof.payload, proof.signature])
    await expect(db.query('select public.portal_workspace_snapshot($1, $2)', [proof.payload, proof.signature]))
      .rejects.toThrow()
    await db.exec('reset role')
    await db.exec("update private.portal_proof_uses set used_at = now() - interval '11 minutes'")
    await asUser(userA)
    await workspaceSnapshot(userA)
    await db.exec('reset role')
    const oldProofs = await db.query<{ count: number }>(
      "select count(*)::int as count from private.portal_proof_uses where used_at < now() - interval '10 minutes'",
    )
    expect(oldProofs.rows[0].count).toBe(0)
    await db.exec("update private.portal_settings set terms_version = 'cgu-2'")
    await asUser(userA)
    await expect(workspaceSnapshot(userA)).rejects.toThrow('not authorized')
    await db.exec('reset role')
    await db.exec('update private.portal_settings set is_open = false')
    await asUser(userA)
    await expect(workspaceSnapshot(userA)).rejects.toThrow('not authorized')
    await db.exec('reset role')
    await db.exec('set role anon')
    await expect(db.query('select public.portal_workspace_snapshot($1, $2)', [proof.payload, proof.signature]))
      .rejects.toThrow()
  })
})

describe('PostgreSQL SAVE safeguards', () => {
  it('preserves existing SAVE exercises, responses and evaluations across the additive migration', () => {
    expect(saveBeforeUpgrade.exercises).toHaveLength(1)
    expect(saveBeforeUpgrade.submissions[0].evaluations[0].feedback).toBe('Appréciation existante')
    expect(saveAfterUpgrade).toEqual(saveBeforeUpgrade)
  })

  it('requires explicit permissions and preserves isolated answers and evaluations through withdrawal and revocation', async () => {
    await openPortal()
    for (const id of [userA, userB, admin, communicator]) await createUser(id)
    await db.exec('update auth.users set email_confirmed_at = now()')
    await asUser(userA)
    await submit(userA)
    expect(await savePermissions(userA)).toEqual({ canLearn: false, canManage: false })
    await expect(saveSnapshot(userA)).rejects.toThrow('not authorized')
    await expect(db.query('select * from private.save_submissions')).rejects.toThrow()
    await db.exec('reset role')
    await asUser(userB)
    await submit(userB)
    await db.exec('reset role')
    await db.query("insert into private.workspace_permissions (user_id, permission) values ($1, 'programme'), ($2, 'communication')", [admin, communicator])

    await asUser(communicator)
    await expect(saveCommand(communicator, 'save-exercise-publish', {
      exerciseType: 'exercice', title: 'Exercice', instructions: 'Consigne',
    })).rejects.toThrow('not authorized')
    await expect(saveSnapshot(communicator)).rejects.toThrow('not authorized')
    await db.exec('reset role')

    await asUser(admin)
    expect(await savePermissions(admin)).toEqual({ canLearn: false, canManage: true })
    await expect(saveCommand(admin, 'save-exercise-publish', {
      exerciseType: 'quiz', title: 'Exercice', instructions: 'Consigne',
    })).rejects.toThrow()
    await expect(saveCommand(admin, 'save-exercise-publish', {
      exerciseType: 'exercice', title: 'Titre\u0001', instructions: 'Consigne',
    })).rejects.toThrow()
    await saveCommand(admin, 'save-exercise-publish', {
      exerciseType: 'exercice', title: 'Exercice pratique', instructions: 'Consigne pratique',
    })
    await saveCommand(admin, 'save-exercise-publish', {
      exerciseType: 'test', title: 'Test d’aptitudes', instructions: 'Consigne du test',
    })
    const managed = await saveSnapshot(admin)
    expect(managed.exercises).toEqual([])
    expect(managed.managedExercises).toHaveLength(2)
    const exercise = managed.managedExercises.find((item) => item.exerciseType === 'exercice')!
    const test = managed.managedExercises.find((item) => item.exerciseType === 'test')!
    await workspaceCommand(admin, 'access-change', { userId: userA, portal: 'save', granted: true })
    await workspaceCommand(admin, 'access-change', { userId: userB, portal: 'save', granted: true })
    await db.exec('reset role')

    await asUser(userA)
    expect(await savePermissions(userA)).toEqual({ canLearn: true, canManage: false })
    expect((await saveSnapshot(userA)).exercises).toHaveLength(2)
    await expect(saveCommand(userA, 'save-submission-create', {
      exerciseId: exercise.id, answer: ' \n ',
    })).rejects.toThrow()
    await expect(saveCommand(userA, 'save-submission-create', {
      exerciseId: exercise.id, answer: 'a'.repeat(2001),
    })).rejects.toThrow()
    await saveCommand(userA, 'save-submission-create', { exerciseId: exercise.id, answer: 'Réponse privée A1' })
    await saveCommand(userA, 'save-submission-create', { exerciseId: exercise.id, answer: 'Réponse privée A2' })
    const ownA = await saveSnapshot(userA)
    expect(ownA.submissions).toHaveLength(2)
    expect(ownA.managedExercises).toEqual([])
    expect(ownA.managedSubmissions).toEqual([])
    const answerA = ownA.submissions.find((item) => item.answer === 'Réponse privée A1')!
    await expect(saveCommand(userA, 'save-evaluation-create', {
      submissionId: answerA.id, feedback: 'Auto-évaluation',
    })).rejects.toThrow('not authorized')
    await db.exec('reset role')

    await asUser(userB)
    expect((await saveSnapshot(userB)).submissions).toEqual([])
    const forgedOwner = signedProof('save-read', userA)
    await expect(db.query('select public.portal_save_snapshot($1, $2)', [forgedOwner.payload, forgedOwner.signature]))
      .rejects.toThrow('not authorized')
    await saveCommand(userB, 'save-submission-create', { exerciseId: exercise.id, answer: 'Réponse privée B' })
    expect((await saveSnapshot(userB)).submissions.map((item) => item.answer)).toEqual(['Réponse privée B'])
    await db.exec('reset role')

    await asUser(admin)
    expect((await saveSnapshot(admin)).managedSubmissions).toHaveLength(3)
    await saveCommand(admin, 'save-evaluation-create', { submissionId: answerA.id, feedback: 'Appréciation initiale' })
    await saveCommand(admin, 'save-exercise-withdraw', { exerciseId: exercise.id })
    await saveCommand(admin, 'save-exercise-withdraw', { exerciseId: test.id })
    await saveCommand(admin, 'save-evaluation-create', { submissionId: answerA.id, feedback: 'Précision ultérieure' })
    await expect(saveCommand(admin, 'save-exercise-withdraw', { exerciseId: exercise.id }))
      .rejects.toThrow('not available')
    await db.exec('reset role')

    await asUser(userA)
    const afterReview = await saveSnapshot(userA)
    expect(afterReview.exercises.map((item) => item.id)).toEqual([exercise.id])
    expect(afterReview.exercises[0].withdrawnAt).not.toBeNull()
    expect(afterReview.submissions.find((item) => item.id === answerA.id)?.evaluations.map((item) => item.feedback).sort())
      .toEqual(['Appréciation initiale', 'Précision ultérieure'].sort())
    await expect(saveCommand(userA, 'save-submission-create', {
      exerciseId: exercise.id, answer: 'Après retrait',
    })).rejects.toThrow('not available')
    expect((await workspaceSnapshot(userA)).stages).toEqual([])
    expect((await db.query<{ status: string }>('select status from public.pdhf_applications')).rows[0].status).toBe('soumise')
    await db.exec('reset role')

    await asUser(userB)
    const ownB = await saveSnapshot(userB)
    expect(ownB.exercises.map((item) => item.id)).toEqual([exercise.id])
    expect(ownB.submissions).toHaveLength(1)
    expect(ownB.submissions[0]).toMatchObject({ answer: 'Réponse privée B', evaluations: [] })
    await db.exec('reset role')
    await asUser(admin)
    await workspaceCommand(admin, 'access-change', { userId: userA, portal: 'save', granted: false })
    await db.exec('reset role')
    await asUser(userA)
    await expect(saveSnapshot(userA)).rejects.toThrow('not authorized')
    await expect(saveCommand(userA, 'save-submission-create', {
      exerciseId: exercise.id, answer: 'Accès retiré',
    })).rejects.toThrow('not authorized')
    await db.exec('reset role')
    await asUser(admin)
    await workspaceCommand(admin, 'access-change', { userId: userA, portal: 'save', granted: true })
    await db.exec('reset role')
    await asUser(userA)
    expect((await saveSnapshot(userA)).submissions).toHaveLength(2)
    await db.exec('reset role')

    const audit = await db.query<{ action: string; subject_user_id: string; details: Record<string, unknown> }>(
      "select action, subject_user_id, details from private.workspace_audit where action like 'save-%' order by id",
    )
    expect(audit.rows.some((row) => row.action === 'save-evaluation-create' && row.subject_user_id === userA)).toBe(true)
    expect(JSON.stringify(audit.rows)).not.toContain('Réponse privée')
    expect(JSON.stringify(audit.rows)).not.toContain('Appréciation initiale')
  })

  it('rejects unsigned, replayed, unconfirmed, outdated-consent and closed requests', async () => {
    await openPortal()
    await createUser(userA)
    await db.query('update auth.users set email_confirmed_at = now() where id = $1', [userA])
    await db.query("insert into private.workspace_access (user_id, portal) values ($1, 'save')", [userA])
    await asUser(userA)
    const proof = signedProof('save-read', userA)
    await expect(db.query('select public.portal_save_snapshot($1, $2)', [proof.payload, '00'.repeat(32)]))
      .rejects.toThrow('not authorized')
    await db.query('select public.portal_save_snapshot($1, $2)', [proof.payload, proof.signature])
    await expect(db.query('select public.portal_save_snapshot($1, $2)', [proof.payload, proof.signature]))
      .rejects.toThrow()
    await db.exec('reset role')
    await db.query('update auth.users set email_confirmed_at = null where id = $1', [userA])
    await asUser(userA)
    await expect(savePermissions(userA)).rejects.toThrow('not authorized')
    await expect(saveSnapshot(userA)).rejects.toThrow('not authorized')
    await db.exec('reset role')
    await db.query('update auth.users set email_confirmed_at = now() where id = $1', [userA])
    await db.exec("update private.portal_settings set terms_version = 'cgu-2'")
    await asUser(userA)
    await expect(saveSnapshot(userA)).rejects.toThrow('not authorized')
    await expect(saveCommand(userA, 'save-submission-create', {
      exerciseId: userA, answer: 'Réponse',
    })).rejects.toThrow('not authorized')
    await db.exec('reset role')
    await db.exec("update private.portal_settings set terms_version = 'cgu-1', is_open = false")
    await asUser(userA)
    await expect(savePermissions(userA)).rejects.toThrow('not authorized')
    await expect(saveSnapshot(userA)).rejects.toThrow('not authorized')
    await expect(saveCommand(userA, 'save-submission-create', {
      exerciseId: userA, answer: 'Réponse',
    })).rejects.toThrow('not authorized')
    await db.exec('reset role')
    await db.exec('set role anon')
    await expect(db.query('select public.portal_save_snapshot($1, $2)', [proof.payload, proof.signature]))
      .rejects.toThrow()
  })
})

describe('PostgreSQL SCI-DI safeguards', () => {
  it('isolates both portals and members while preserving reviewed answers through withdrawal and revocation', async () => {
    await openPortal()
    for (const id of [userA, userB, admin, communicator]) await createUser(id)
    await db.exec('update auth.users set email_confirmed_at = now()')
    for (const id of [userA, userB]) {
      await asUser(id)
      await submit(id)
      await db.exec('reset role')
    }
    await db.query(
      "insert into private.workspace_permissions (user_id, permission) values ($1, 'programme'), ($2, 'communication')",
      [admin, communicator],
    )

    await asUser(userA)
    expect(await sciDiPermissions(userA)).toEqual({ canLearn: false, canManage: false })
    await expect(sciDiSnapshot(userA)).rejects.toThrow('not authorized')
    await expect(sciDiCommand(userA, 'sci-di-exercise-publish', { title: 'Titre', instructions: 'Consigne' }))
      .rejects.toThrow('not authorized')
    await expect(db.query('select * from private.save_exercises')).rejects.toThrow()
    await expect(db.query("select private.learning_snapshot('sci-di', '', '')")).rejects.toThrow()
    await db.exec('reset role')

    await asUser(communicator)
    expect(await sciDiPermissions(communicator)).toEqual({ canLearn: false, canManage: false })
    await expect(sciDiSnapshot(communicator)).rejects.toThrow('not authorized')
    await expect(sciDiCommand(communicator, 'sci-di-exercise-publish', { title: 'Titre', instructions: 'Consigne' }))
      .rejects.toThrow('not authorized')
    await db.exec('reset role')

    await asUser(admin)
    expect(await sciDiPermissions(admin)).toEqual({ canLearn: false, canManage: true })
    expect((await sciDiSnapshot(admin)).managedExercises).toEqual([])
    await expect(sciDiCommand(admin, 'sci-di-exercise-publish', {
      title: 'Titre', instructions: 'Consigne', exerciseType: 'test',
    })).rejects.toThrow('Invalid SCI-DI exercise')
    await expect(sciDiCommand(admin, 'sci-di-exercise-publish', {
      title: 'Titre\u0001', instructions: 'Consigne',
    })).rejects.toThrow()
    await sciDiCommand(admin, 'sci-di-exercise-publish', { title: 'Exercice SCI', instructions: 'Consigne SCI' })
    await sciDiCommand(admin, 'sci-di-exercise-publish', { title: 'Exercice sans réponse', instructions: 'Consigne' })
    await saveCommand(admin, 'save-exercise-publish', {
      exerciseType: 'test', title: 'Test SAVE', instructions: 'Consigne SAVE',
    })
    const managedSci = await sciDiSnapshot(admin)
    const managedSave = await saveSnapshot(admin)
    expect(managedSci.exercises).toEqual([])
    expect(managedSci.managedExercises).toHaveLength(2)
    expect(managedSave.managedExercises).toHaveLength(1)
    const exercise = managedSci.managedExercises.find((item) => item.title === 'Exercice SCI')!
    const unusedExercise = managedSci.managedExercises.find((item) => item.title === 'Exercice sans réponse')!
    const saveExercise = managedSave.managedExercises[0]
    expect(exercise.exerciseType).toBe('exercice')
    for (const id of [userA, userB]) {
      await workspaceCommand(admin, 'access-change', { userId: id, portal: 'sci-di', granted: true })
    }
    await workspaceCommand(admin, 'access-change', { userId: userA, portal: 'save', granted: true })
    await db.exec('reset role')

    await asUser(userA)
    expect(await sciDiPermissions(userA)).toEqual({ canLearn: true, canManage: false })
    expect((await sciDiSnapshot(userA)).exercises).toHaveLength(2)
    expect((await saveSnapshot(userA)).exercises.map((item) => item.id)).toEqual([saveExercise.id])
    await expect(sciDiCommand(userA, 'sci-di-submission-create', { exerciseId: saveExercise.id, answer: 'Mauvais espace' }))
      .rejects.toThrow('not available')
    await expect(saveCommand(userA, 'save-submission-create', { exerciseId: exercise.id, answer: 'Mauvais espace' }))
      .rejects.toThrow('not available')
    await expect(sciDiCommand(userA, 'sci-di-submission-create', { exerciseId: exercise.id, answer: ' \n ' }))
      .rejects.toThrow()
    await expect(sciDiCommand(userA, 'sci-di-submission-create', { exerciseId: exercise.id, answer: 'a'.repeat(2001) }))
      .rejects.toThrow()
    await sciDiCommand(userA, 'sci-di-submission-create', { exerciseId: exercise.id, answer: 'Réponse SCI privée A1' })
    await sciDiCommand(userA, 'sci-di-submission-create', { exerciseId: exercise.id, answer: 'Réponse SCI privée A2' })
    await saveCommand(userA, 'save-submission-create', { exerciseId: saveExercise.id, answer: 'Réponse SAVE' })
    const ownA = await sciDiSnapshot(userA)
    expect(ownA.submissions).toHaveLength(2)
    expect(ownA.managedExercises).toEqual([])
    expect(ownA.managedSubmissions).toEqual([])
    const answerA = ownA.submissions.find((item) => item.answer === 'Réponse SCI privée A1')!
    const saveAnswer = (await saveSnapshot(userA)).submissions[0]
    await expect(sciDiCommand(userA, 'sci-di-evaluation-create', { submissionId: answerA.id, feedback: 'Auto-évaluation' }))
      .rejects.toThrow('not authorized')
    await expect(sciDiCommand(userA, 'sci-di-exercise-withdraw', { exerciseId: exercise.id }))
      .rejects.toThrow('not authorized')
    await db.exec('reset role')

    await asUser(userB)
    expect((await sciDiSnapshot(userB)).submissions).toEqual([])
    await expect(saveSnapshot(userB)).rejects.toThrow('not authorized')
    await sciDiCommand(userB, 'sci-di-submission-create', { exerciseId: exercise.id, answer: 'Réponse SCI privée B' })
    expect((await sciDiSnapshot(userB)).submissions.map((item) => item.answer)).toEqual(['Réponse SCI privée B'])
    await db.exec('reset role')

    await asUser(admin)
    expect((await sciDiSnapshot(admin)).managedSubmissions).toHaveLength(3)
    expect((await saveSnapshot(admin)).managedSubmissions).toHaveLength(1)
    await expect(sciDiCommand(admin, 'sci-di-evaluation-create', { submissionId: saveAnswer.id, feedback: 'Mauvais espace' }))
      .rejects.toThrow('not available')
    await expect(saveCommand(admin, 'save-evaluation-create', { submissionId: answerA.id, feedback: 'Mauvais espace' }))
      .rejects.toThrow('not available')
    await expect(sciDiCommand(admin, 'sci-di-exercise-withdraw', { exerciseId: saveExercise.id }))
      .rejects.toThrow('not available')
    await expect(saveCommand(admin, 'save-exercise-withdraw', { exerciseId: exercise.id }))
      .rejects.toThrow('not available')
    await sciDiCommand(admin, 'sci-di-evaluation-create', { submissionId: answerA.id, feedback: 'Appréciation SCI' })
    await sciDiCommand(admin, 'sci-di-exercise-withdraw', { exerciseId: exercise.id })
    await sciDiCommand(admin, 'sci-di-exercise-withdraw', { exerciseId: unusedExercise.id })
    await sciDiCommand(admin, 'sci-di-evaluation-create', { submissionId: answerA.id, feedback: 'Précision SCI' })
    await expect(sciDiCommand(admin, 'sci-di-exercise-withdraw', { exerciseId: exercise.id }))
      .rejects.toThrow('not available')
    await db.exec('reset role')

    await asUser(userA)
    const reviewed = await sciDiSnapshot(userA)
    expect(reviewed.exercises.map((item) => item.id)).toEqual([exercise.id])
    expect(reviewed.exercises[0].withdrawnAt).not.toBeNull()
    expect(reviewed.submissions.find((item) => item.id === answerA.id)?.evaluations.map((item) => item.feedback).sort())
      .toEqual(['Appréciation SCI', 'Précision SCI'].sort())
    await expect(sciDiCommand(userA, 'sci-di-submission-create', { exerciseId: exercise.id, answer: 'Après retrait' }))
      .rejects.toThrow('not available')
    expect((await workspaceSnapshot(userA)).stages).toEqual([])
    expect((await db.query<{ status: string }>('select status from public.pdhf_applications')).rows[0].status).toBe('soumise')
    await db.exec('reset role')

    await asUser(userB)
    const ownB = await sciDiSnapshot(userB)
    expect(ownB.submissions).toHaveLength(1)
    expect(ownB.submissions[0]).toMatchObject({ answer: 'Réponse SCI privée B', evaluations: [] })
    await db.exec('reset role')
    await asUser(admin)
    await workspaceCommand(admin, 'access-change', { userId: userA, portal: 'sci-di', granted: false })
    await db.exec('reset role')
    await asUser(userA)
    await expect(sciDiSnapshot(userA)).rejects.toThrow('not authorized')
    await expect(sciDiCommand(userA, 'sci-di-submission-create', { exerciseId: exercise.id, answer: 'Accès retiré' }))
      .rejects.toThrow('not authorized')
    expect((await saveSnapshot(userA)).submissions[0].answer).toBe('Réponse SAVE')
    await db.exec('reset role')
    await asUser(admin)
    await workspaceCommand(admin, 'access-change', { userId: userA, portal: 'sci-di', granted: true })
    await db.exec('reset role')
    await asUser(userA)
    expect((await sciDiSnapshot(userA)).submissions).toHaveLength(2)
    await db.exec('reset role')

    await db.query("delete from private.workspace_permissions where user_id = $1 and permission = 'programme'", [admin])
    await asUser(admin)
    await expect(sciDiSnapshot(admin)).rejects.toThrow('not authorized')
    await expect(sciDiCommand(admin, 'sci-di-evaluation-create', { submissionId: answerA.id, feedback: 'Après retrait' }))
      .rejects.toThrow('not authorized')
    await db.exec('reset role')
    await expect(db.query(`
      insert into private.save_exercises (portal, exercise_type, title, instructions)
      values ('sci-di', 'test', 'Titre', 'Consigne')
    `)).rejects.toThrow()
    const audit = await db.query<{ action: string; subject_user_id: string; details: Record<string, unknown> }>(
      "select action, subject_user_id, details from private.workspace_audit where action like 'sci-di-%' order by id",
    )
    expect(audit.rows.some((row) => row.action === 'sci-di-evaluation-create' && row.subject_user_id === userA)).toBe(true)
    expect(JSON.stringify(audit.rows)).not.toContain('Réponse SCI privée')
    expect(JSON.stringify(audit.rows)).not.toContain('Appréciation SCI')
  })

  it('rejects forged, replayed, wrong-portal, unconfirmed, outdated-consent and closed requests', async () => {
    await openPortal()
    await createUser(userA)
    await db.query('update auth.users set email_confirmed_at = now() where id = $1', [userA])
    await db.query("insert into private.workspace_access (user_id, portal) values ($1, 'sci-di')", [userA])
    await asUser(userA)
    const proof = signedProof('sci-di-read', userA)
    const wrongPortal = signedProof('save-read', userA)
    const wrongOwner = signedProof('sci-di-read', userB)
    await expect(db.query('select public.portal_scidi_snapshot($1, $2)', [proof.payload, '00'.repeat(32)]))
      .rejects.toThrow('not authorized')
    await expect(db.query('select public.portal_scidi_snapshot($1, $2)', [wrongPortal.payload, wrongPortal.signature]))
      .rejects.toThrow('not authorized')
    await expect(db.query('select public.portal_scidi_snapshot($1, $2)', [wrongOwner.payload, wrongOwner.signature]))
      .rejects.toThrow('not authorized')
    await db.query('select public.portal_scidi_snapshot($1, $2)', [proof.payload, proof.signature])
    await expect(db.query('select public.portal_scidi_snapshot($1, $2)', [proof.payload, proof.signature])).rejects.toThrow()
    await db.exec('reset role')
    await db.query('update auth.users set email_confirmed_at = null where id = $1', [userA])
    await asUser(userA)
    await expect(sciDiPermissions(userA)).rejects.toThrow('not authorized')
    await expect(sciDiSnapshot(userA)).rejects.toThrow('not authorized')
    await db.exec('reset role')
    await db.query('update auth.users set email_confirmed_at = now() where id = $1', [userA])
    await db.exec("update private.portal_settings set terms_version = 'cgu-2'")
    await asUser(userA)
    await expect(sciDiSnapshot(userA)).rejects.toThrow('not authorized')
    await expect(sciDiCommand(userA, 'sci-di-submission-create', { exerciseId: userA, answer: 'Réponse' }))
      .rejects.toThrow('not authorized')
    await db.exec('reset role')
    await db.exec("update private.portal_settings set terms_version = 'cgu-1', is_open = false")
    await asUser(userA)
    await expect(sciDiPermissions(userA)).rejects.toThrow('not authorized')
    await expect(sciDiSnapshot(userA)).rejects.toThrow('not authorized')
    await expect(sciDiCommand(userA, 'sci-di-submission-create', { exerciseId: userA, answer: 'Réponse' }))
      .rejects.toThrow('not authorized')
    await db.exec('reset role')
    await db.exec('set role anon')
    await expect(db.query('select public.portal_scidi_snapshot($1, $2)', [proof.payload, proof.signature])).rejects.toThrow()
  })
})

describe.each([
  { name: 'SAVE', portal: 'save', rpcPrefix: 'save' },
  { name: 'SCI-DI', portal: 'sci-di', rpcPrefix: 'scidi' },
])('$name HTTP and PostgreSQL journey', ({ portal, rpcPrefix }) => {
  it('publishes, submits and evaluates through the real API and signed database functions', async () => {
    await openPortal()
    for (const id of [userA, userB, admin]) await createUser(id)
    await db.exec('update auth.users set email_confirmed_at = now()')
    await db.query("insert into private.workspace_permissions (user_id, permission) values ($1, 'programme')", [admin])
    await db.query('insert into private.workspace_access (user_id, portal) values ($1, $2)', [userA, portal])

    const ids = new Set([userA, userB, admin])
    const user = (id: string) => ({
      id, aud: 'authenticated', role: 'authenticated', email: `${id}@example.test`,
      email_confirmed_at: '2026-01-01T10:00:00Z', app_metadata: {}, user_metadata: {},
      created_at: '2026-01-01T10:00:00Z',
    })
    const tokenFor = (id: string) => {
      const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url')
      return `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({
        sub: id, role: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600,
      })}.test-signature`
    }
    const respond = (res: ServerResponse, status: number, body: unknown) => {
      res.writeHead(status, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify(body))
    }
    const bodyOf = async (req: IncomingMessage) => {
      const chunks: Buffer[] = []
      for await (const chunk of req) chunks.push(Buffer.from(chunk))
      return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}') as Record<string, unknown>
    }
    const listen = async (server: Server) => {
      await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
      const address = server.address()
      if (!address || typeof address === 'string') throw new Error('Expected a TCP address')
      return `http://127.0.0.1:${address.port}`
    }
    const identify = (req: IncomingMessage) => {
      const token = req.headers.authorization?.replace(/^Bearer /, '') ?? ''
      try {
        const payload = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8')) as { sub?: string }
        return payload.sub && ids.has(payload.sub) ? payload.sub : null
      } catch {
        return null
      }
    }
    const provider = createServer((req, res) => {
      void (async () => {
        const path = new URL(req.url ?? '/', 'http://localhost').pathname
        if (path === '/auth/v1/settings') {
          return respond(res, 200, { mailer_autoconfirm: false, external: { email: true } })
        }
        if (path === '/auth/v1/token') {
          const body = await bodyOf(req)
          const id = String(body.email ?? '').split('@')[0]
          if (!ids.has(id) || body.password !== 'test-password') return respond(res, 400, { message: 'Invalid credentials' })
          return respond(res, 200, {
            access_token: tokenFor(id), token_type: 'bearer', expires_in: 3600,
            expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: `refresh-${id}`, user: user(id),
          })
        }
        if (path === '/rest/v1/rpc/portal_configuration') {
          const body = await bodyOf(req)
          const result = await db.query('select * from public.portal_configuration($1)', [body.server_proof])
          return respond(res, 200, result.rows)
        }
        const id = identify(req)
        if (!id) return respond(res, 401, { message: 'Invalid token' })
        if (path === '/auth/v1/user') return respond(res, 200, user(id))
        await asUser(id)
        try {
          if (path === '/rest/v1/member_profiles') {
            const result = await db.query(
              'select humanet_id, first_name, last_name, birth_date, country, city, phone, terms_version, privacy_version from public.member_profiles where user_id = $1',
              [id],
            )
            return respond(res, 200, result.rows)
          }
          if (path === '/rest/v1/pdhf_applications') {
            const result = await db.query('select status, submitted_at from public.pdhf_applications where user_id = $1', [id])
            return respond(res, 200, result.rows)
          }
          const rpc = path.split('/').pop()
          if (rpc && [
            `portal_${rpcPrefix}_permissions`, `portal_${rpcPrefix}_snapshot`, `portal_${rpcPrefix}_command`,
          ].includes(rpc)) {
            const body = await bodyOf(req)
            const result = await db.query<{ value: unknown }>(
              `select public.${rpc}($1, $2) as value`, [body.proof_payload, body.proof_signature],
            )
            if (rpc === `portal_${rpcPrefix}_command`) {
              res.writeHead(204)
              return res.end()
            }
            return respond(res, 200, result.rows[0].value)
          }
          return respond(res, 404, { message: 'Unexpected test route' })
        } catch (error) {
          const code = typeof error === 'object' && error && 'code' in error ? String(error.code) : 'test_error'
          return respond(res, code === '42501' ? 403 : 400, { code, message: 'Database request failed' })
        } finally {
          await db.exec('reset role')
        }
      })().catch((error: unknown) => {
        console.error('Test provider failed', error)
        if (!res.headersSent) respond(res, 500, { message: 'Test provider failed' })
        else res.destroy()
      })
    })
    const providerUrl = await listen(provider)
    const env: Record<string, string> = {
      NODE_ENV: 'test', PORTAL_ENABLED: 'true', PORTAL_READINESS_CONFIRMED: 'true',
      APP_URL: '', SUPABASE_URL: providerUrl, SUPABASE_ANON_KEY: 'sb_publishable_test',
      PORTAL_SIGNING_SECRET: secret,
    }
    const handler = createPortalHandler(env)
    const app = createServer((req, res) => { void handler(req, res) })
    const appUrl = await listen(app)
    env.APP_URL = appUrl
    const post = (action: string, value: unknown, cookie = '') => fetch(`${appUrl}/api/portal?action=${action}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: appUrl, ...(cookie ? { Cookie: cookie } : {}) },
      body: JSON.stringify(value),
    })
    const getLearning = (cookie: string) => fetch(`${appUrl}/api/portal?action=${portal}`, { headers: { Cookie: cookie } })
    const signIn = async (id: string) => {
      const response = await post('signin', { email: `${id}@example.test`, password: 'test-password' })
      expect(response.status).toBe(200)
      return response.headers.getSetCookie().map((cookie) => cookie.split(';', 1)[0]).join('; ')
    }

    try {
      const managerCookie = await signIn(admin)
      const memberCookie = await signIn(userA)
      const otherCookie = await signIn(userB)
      const publication = {
        kind: `${portal}-exercise-publish`, title: 'Exercice', instructions: 'Consigne',
        ...(portal === 'save' ? { exerciseType: 'test' } : {}),
      }
      const write = `${portal}-write`
      expect((await getLearning(otherCookie)).status).toBe(403)
      expect((await post(write, publication, memberCookie)).status).toBe(403)
      expect((await post(write, publication, managerCookie)).status).toBe(200)
      const manager = saveWorkspaceSchema.parse(await (await getLearning(managerCookie)).json())
      expect(manager.managedExercises).toHaveLength(1)
      const exerciseId = manager.managedExercises[0].id
      expect((await post(write, {
        kind: `${portal}-submission-create`, exerciseId, answer: 'Réponse de test',
      }, memberCookie)).status).toBe(200)
      const member = saveWorkspaceSchema.parse(await (await getLearning(memberCookie)).json())
      expect(member.submissions).toHaveLength(1)
      expect(member.managedSubmissions).toEqual([])
      await db.query('insert into private.workspace_access (user_id, portal) values ($1, $2)', [userB, portal])
      const other = saveWorkspaceSchema.parse(await (await getLearning(otherCookie)).json())
      expect(other.exercises).toHaveLength(1)
      expect(other.submissions).toEqual([])
      expect((await post(write, {
        kind: `${portal}-evaluation-create`, submissionId: member.submissions[0].id, feedback: 'Appréciation de test',
      }, managerCookie)).status).toBe(200)
      const reviewed = saveWorkspaceSchema.parse(await (await getLearning(memberCookie)).json())
      expect(reviewed.submissions[0].evaluations[0].feedback).toBe('Appréciation de test')
      expect((await post(write, { kind: `${portal}-exercise-withdraw`, exerciseId }, managerCookie)).status).toBe(200)
      const withdrawn = saveWorkspaceSchema.parse(await (await getLearning(memberCookie)).json())
      expect(withdrawn.exercises[0].withdrawnAt).not.toBeNull()
      expect(withdrawn.submissions[0].evaluations).toHaveLength(1)
      expect((await post(write, {
        kind: `${portal}-submission-create`, exerciseId, answer: 'Après retrait',
      }, memberCookie)).status).toBe(403)
      await db.query('delete from private.workspace_access where user_id = $1 and portal = $2', [userA, portal])
      expect((await getLearning(memberCookie)).status).toBe(403)
      await db.query('insert into private.workspace_access (user_id, portal) values ($1, $2)', [userA, portal])
      expect(saveWorkspaceSchema.parse(await (await getLearning(memberCookie)).json()).submissions).toHaveLength(1)
      await db.exec('update private.portal_settings set is_open = false')
      expect((await getLearning(memberCookie)).status).toBe(503)
      expect((await post(write, {
        kind: `${portal}-submission-create`, exerciseId, answer: 'Fermé',
      }, memberCookie)).status).toBe(503)
    } finally {
      await Promise.all([
        new Promise<void>((resolve) => app.close(() => resolve())),
        new Promise<void>((resolve) => provider.close(() => resolve())),
      ])
    }
  }, 120_000)
})

afterAll(async () => {
  await db.close()
}, 30_000)

describe('PostgreSQL network, grade and badges', () => {
  async function networkSnapshot(userId: string) {
    const proof = signedProof('network-read', userId)
    const result = await db.query<{ snapshot: unknown }>(
      'select public.portal_network_snapshot($1, $2) as snapshot', [proof.payload, proof.signature],
    )
    return networkSnapshotSchema.parse(result.rows[0].snapshot)
  }

  it('links a sponsor, counts nine generations and awards badges', async () => {
    await openPortal()
    await createUser(userA)
    await db.query('update auth.users set email_confirmed_at = now() where id = $1', [userA])
    const sponsorCode = (await db.query<{ humanet_id: string }>(
      'select humanet_id from public.member_profiles where user_id = $1', [userA],
    )).rows[0].humanet_id
    await expect(createUser(userB, { ...metadata, sponsorCode: 'HUM-00000000000000000000000000000000' }))
      .rejects.toThrow('Invalid sponsor code')
    await createUser(userB, { ...metadata, sponsorCode })
    await db.query('update auth.users set email_confirmed_at = now() where id = $1', [userB])

    await asUser(userA)
    const sponsorView = await networkSnapshot(userA)
    expect(sponsorView.referralCode).toBe(sponsorCode)
    expect(sponsorView.sponsor).toBeNull()
    expect(sponsorView.total).toBe(1)
    expect(sponsorView.generations).toHaveLength(9)
    expect(sponsorView.generations[0]).toMatchObject({ generation: 1, count: 1 })
    expect(sponsorView.generations[1]).toMatchObject({ generation: 2, count: 0 })
    expect(sponsorView.generations[0].members[0]).toMatchObject({ firstName: 'Alex', lastName: 'Exemple' })
    expect(sponsorView.grade).toBe('candidat')
    expect(sponsorView.badges).toEqual(expect.arrayContaining(['bienvenue', 'parrain']))
    const forged = signedProof('network-read', userA)
    await expect(db.query('select public.portal_network_snapshot($1, $2)', [forged.payload, '00'.repeat(32)]))
      .rejects.toThrow('not authorized')
    await db.exec('reset role')

    await asUser(userB)
    await submit(userB)
    const memberView = await networkSnapshot(userB)
    expect(memberView.sponsor).toMatchObject({ humanetId: sponsorCode })
    expect(memberView.total).toBe(0)
    expect(memberView.badges).toEqual(expect.arrayContaining(['bienvenue', 'candidature']))
    expect(memberView.badges).not.toContain('parrain')
    await db.exec('reset role')
  })
})

describe('PostgreSQL member and application safeguards', () => {
  it('starts closed and rejects direct registrations or opening without legal documents', async () => {
    const config = await db.query<{ is_open: boolean }>("select is_open from public.portal_configuration('')")
    expect(config.rows[0].is_open).toBe(false)
    await expect(createUser(userA)).rejects.toThrow('registration is not available')
    await expect(db.exec('update private.portal_settings set is_open = true')).rejects.toThrow()
    const users = await db.query<{ count: number }>('select count(*)::int as count from auth.users')
    expect(users.rows[0].count).toBe(0)
  })

  it('validates consent and profile fields even when the Auth endpoint is called directly', async () => {
    await openPortal()
    await expect(db.query(
      'insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3::jsonb)',
      [userA, `${userA}@example.test`, JSON.stringify(metadata)],
    )).rejects.toThrow('not authorized')
    await expect(createUser(userA, { ...metadata, acceptedTerms: false })).rejects.toThrow('consent')
    await expect(createUser(userA, { ...metadata, termsVersion: 'old' })).rejects.toThrow('consent')
    await expect(createUser(userA, { ...metadata, birthDate: '2999-01-01' })).rejects.toThrow()
    await expect(createUser(userA, { ...metadata, phone: '123' })).rejects.toThrow()
    await createUser(userA)
    const result = await db.query<{ humanet_id: string; count: number }>(`
      select p.humanet_id, count(c.id)::int as count
      from public.member_profiles p join private.member_consents c on c.user_id = p.user_id
      group by p.humanet_id
    `)
    expect(result.rows[0].humanet_id).toMatch(/^HUM-[A-F0-9]{32}$/)
    expect(result.rows[0].count).toBe(1)
  })

  it('allows only confirmed owners to read and submit, without changing application status', async () => {
    await openPortal()
    await createUser(userA)
    await createUser(userB)
    await db.query('update auth.users set email_confirmed_at = now() where id = $1', [userA])
    await asUser(userB)
    expect((await db.query('select * from public.member_profiles')).rows).toHaveLength(0)
    await expect(submit(userB)).rejects.toThrow()
    await db.exec('reset role')

    await asUser(userA)
    expect((await db.query('select * from public.member_profiles')).rows).toHaveLength(1)
    expect((await db.query('select * from public.member_profiles where user_id = $1', [userB])).rows).toHaveLength(0)
    await expect(db.query('insert into public.pdhf_applications (user_id) values ($1)', [userB])).rejects.toThrow()
    await expect(db.query("insert into public.pdhf_applications (user_id, status) values ($1, 'acceptee')", [userA])).rejects.toThrow()
    await expect(submit(userB)).rejects.toThrow()
    await submit(userA)
    await expect(db.query("update public.pdhf_applications set status = 'acceptee'")).rejects.toThrow()
    await expect(submit(userA)).rejects.toThrow()
    await expect(db.query('select * from private.application_status_history')).rejects.toThrow()
    const application = await db.query<{ status: string }>('select status from public.pdhf_applications')
    expect(application.rows[0].status).toBe('soumise')

    await db.exec('reset role')
    await db.exec("update public.pdhf_applications set status = 'en_cours'")
    await asUser(userA)
    const updated = await db.query<{ status: string }>('select status from public.pdhf_applications')
    expect(updated.rows[0].status).toBe('en_cours')
    await db.exec('reset role')
    await db.query('update auth.users set email_confirmed_at = now() where id = $1', [userB])
    await asUser(userB)
    expect((await db.query('select * from public.member_profiles')).rows).toHaveLength(1)
    expect((await db.query('select * from public.pdhf_applications')).rows).toHaveLength(0)
    await db.exec('reset role')
    const history = await db.query<{ new_status: string }>('select new_status from private.application_status_history order by id')
    expect(history.rows.map((row) => row.new_status)).toEqual(['soumise', 'en_cours'])
  })

  it('requires renewed consent when legal document versions change', async () => {
    await openPortal()
    await createUser(userA)
    await db.query('update auth.users set email_confirmed_at = now() where id = $1', [userA])
    await db.exec("update private.portal_settings set terms_version = 'cgu-2'")
    await asUser(userA)
    await expect(submit(userA)).rejects.toThrow()
    const oldConsent = signedProof('consent', userA, { acceptedTerms: true, termsVersion: 'cgu-1', privacyVersion: 'privacy-1' })
    await expect(db.query('select public.portal_accept_terms($1, $2)', [oldConsent.payload, oldConsent.signature])).rejects.toThrow()
    const consent = signedProof('consent', userA, { acceptedTerms: true, termsVersion: 'cgu-2', privacyVersion: 'privacy-1' })
    await db.query('select public.portal_accept_terms($1, $2)', [consent.payload, consent.signature])
    await expect(db.query('select public.portal_accept_terms($1, $2)', [consent.payload, consent.signature])).rejects.toThrow()
    await submit(userA)
    await db.exec('reset role')
    const consents = await db.query<{ terms_version: string }>('select terms_version from private.member_consents order by id')
    expect(consents.rows.map((row) => row.terms_version)).toEqual(['cgu-1', 'cgu-2'])
  })

  it('rejects forged, expired and wrong-owner write proofs', async () => {
    await openPortal()
    await createUser(userA)
    await db.query('update auth.users set email_confirmed_at = now() where id = $1', [userA])
    await asUser(userA)
    const proof = signedProof('application', userA)
    await expect(db.query('select public.portal_submit_application($1, $2)', [
      proof.payload.replace(userA, userB), proof.signature,
    ])).rejects.toThrow('not authorized')
    const stalePayload = JSON.stringify({
      operation: 'application', identity: userA, issuedAt: Math.floor(Date.now() / 1000) - 600,
      nonce: randomBytes(16).toString('hex'),
    })
    const staleSignature = createHmac('sha256', Buffer.from(secret, 'hex')).update(stalePayload).digest('hex')
    await expect(db.query('select public.portal_submit_application($1, $2)', [stalePayload, staleSignature])).rejects.toThrow('expired')
    await submit(userA)
    const application = await db.query<{ status: string }>('select status from public.pdhf_applications')
    expect(application.rows[0].status).toBe('soumise')
  })
})
