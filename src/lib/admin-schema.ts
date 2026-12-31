import { z } from 'zod'

import { adminKycSnapshotSchema } from './kyc-schema.ts'

export const adminRoles = [
  'super_admin',
  'admin_general',
  'admin_pdhf',
  'admin_finance',
  'manager_members',
  'manager_formations',
  'manager_projects',
  'manager_portal',
  'support',
] as const

export type AdminRole = (typeof adminRoles)[number]

export const roleLabels: Record<AdminRole, string> = {
  super_admin: 'Super Administrateur',
  admin_general: 'Administrateur général',
  admin_pdhf: 'Administrateur PDHF',
  admin_finance: 'Administrateur financier',
  manager_members: 'Gestionnaire des membres',
  manager_formations: 'Responsable des formations',
  manager_projects: 'Responsable des projets',
  manager_portal: 'Gestionnaire de portail',
  support: 'Support',
}

export const adminRoleDescriptions: Record<AdminRole, string> = {
  super_admin: 'Accès complet, administration des comptes et de la sécurité.',
  admin_general: 'Supervision de tous les modules, sauf la gestion des administrateurs et les écritures financières.',
  admin_pdhf: 'Candidatures, décisions, étapes PDHF et réseau.',
  admin_finance: 'Module financier, rapports financiers et journal d’audit.',
  manager_members: 'Membres, candidatures (consultation), réseau et écosystème.',
  manager_formations: 'Formations, ressources et annonces.',
  manager_projects: 'Projets, jalons et suivi des porteurs.',
  manager_portal: 'Écosystème, accès aux portails, ressources et annonces.',
  support: 'Consultation des membres, candidatures, PDHF et rapports.',
}

export const adminPermissions = [
  'dashboard.view',
  'members.view',
  'members.manage',
  'applications.view',
  'applications.manage',
  'pdhf.view',
  'pdhf.manage',
  'network.view',
  'network.manage',
  'ecosystem.view',
  'ecosystem.manage',
  'formations.view',
  'formations.manage',
  'projects.view',
  'projects.manage',
  'finance.view',
  'finance.manage',
  'ai.view',
  'reports.view',
  'reports.export',
  'security.view',
  'security.manage',
  'admins.view',
  'admins.manage',
  'settings.view',
  'audit.view',
] as const

export type AdminPermission = (typeof adminPermissions)[number]

export const permissionLabels: Record<AdminPermission, string> = {
  'dashboard.view': 'Consulter le tableau de bord',
  'members.view': 'Consulter les membres',
  'members.manage': 'Suspendre ou réactiver un membre',
  'applications.view': 'Consulter les candidatures',
  'applications.manage': 'Décider et annoter les candidatures',
  'pdhf.view': 'Consulter le PDHF',
  'pdhf.manage': 'Valider les étapes PDHF',
  'network.view': 'Consulter le réseau',
  'network.manage': 'Corriger une relation de parrainage',
  'ecosystem.view': 'Consulter l’écosystème',
  'ecosystem.manage': 'Gérer les accès aux portails',
  'formations.view': 'Consulter les formations',
  'formations.manage': 'Gérer les formations, leçons, fichiers pédagogiques, ressources et annonces',
  'projects.view': 'Consulter les projets',
  'projects.manage': 'Gérer les projets',
  'finance.view': 'Consulter le module financier',
  'finance.manage': 'Gérer le module financier',
  'ai.view': 'Accéder à HUMANET AI',
  'reports.view': 'Consulter les rapports',
  'reports.export': 'Exporter les rapports',
  'security.view': 'Consulter la sécurité et les sessions',
  'security.manage': 'Révoquer les sessions administratives',
  'admins.view': 'Consulter les administrateurs',
  'admins.manage': 'Gérer les administrateurs',
  'settings.view': 'Consulter les paramètres',
  'audit.view': 'Consulter le journal d’audit',
}

const timestamp = z.string()
const nullableTimestamp = z.string().nullable()
const portalName = z.enum(['save', 'sci-di', 'copro-ai'])
const applicationStatus = z.enum(['soumise', 'en_cours', 'acceptee', 'refusee'])
const uuid = z.string()

export const ecosystemSnapshotSchema = z.object({
  slug: z.string(),
  name: z.string(),
  configured: z.boolean(),
  activity: z.number().int().nonnegative(),
  note: z.string(),
})

export type AdminEcosystemEntry = z.infer<typeof ecosystemSnapshotSchema>

const memberItemSchema = z.object({
  userId: uuid,
  humanetId: z.string(),
  firstName: z.string(),
  lastName: z.string(),
  email: z.string(),
  birthDate: z.string(),
  country: z.string(),
  city: z.string(),
  phone: z.string(),
  photoUrl: z.string().nullable().optional(),
  createdAt: timestamp,
  suspendedAt: nullableTimestamp,
  emailConfirmedAt: nullableTimestamp,
  lastSignInAt: nullableTimestamp,
  applicationStatus: applicationStatus.nullable(),
  applicationSubmittedAt: nullableTimestamp,
  grade: z.string(),
  badges: z.array(z.string()),
  access: z.array(portalName),
  stages: z.array(z.number().int().min(1).max(11)),
  projectsCount: z.number().int().nonnegative(),
  directCount: z.number().int().nonnegative(),
  sponsor: z.object({
    userId: uuid,
    humanetId: z.string(),
    firstName: z.string(),
    lastName: z.string(),
  }).nullable(),
})

export type AdminMember = z.infer<typeof memberItemSchema>

const applicationItemSchema = z.object({
  id: uuid,
  userId: uuid,
  humanetId: z.string(),
  firstName: z.string(),
  lastName: z.string(),
  email: z.string(),
  birthDate: z.string(),
  country: z.string(),
  city: z.string(),
  phone: z.string(),
  status: applicationStatus,
  submittedAt: timestamp,
  access: z.array(portalName),
  stages: z.array(z.number().int().min(1).max(11)),
  notes: z.array(z.object({
    id: uuid,
    body: z.string(),
    createdAt: timestamp,
    authorName: z.string(),
  })),
  history: z.array(z.object({
    previousStatus: applicationStatus.nullable(),
    newStatus: applicationStatus,
    changedAt: timestamp,
  })),
})

export type AdminApplication = z.infer<typeof applicationItemSchema>

const networkMemberSchema = z.object({
  userId: uuid,
  humanetId: z.string(),
  firstName: z.string(),
  lastName: z.string(),
  joinedAt: timestamp,
  sponsorUserId: uuid.nullable(),
})

export type AdminNetworkMember = z.infer<typeof networkMemberSchema>

const activitySchema = z.object({
  id: z.string(),
  type: z.string(),
  date: timestamp,
  title: z.string(),
  detail: z.string(),
  view: z.string(),
})

export type AdminActivity = z.infer<typeof activitySchema>

const alertSchema = z.object({
  id: z.string(),
  severity: z.enum(['info', 'warning', 'critical']),
  title: z.string(),
  detail: z.string(),
  view: z.string(),
  count: z.number().int().optional(),
})

export type AdminAlert = z.infer<typeof alertSchema>

const dashboardSchema = z.object({
  kpis: z.object({
    membersTotal: z.number().int().nonnegative().nullable(),
    membersActive: z.number().int().nonnegative().nullable(),
    membersSuspended: z.number().int().nonnegative().nullable(),
    applicationsPending: z.number().int().nonnegative().nullable(),
    pdhfParticipants: z.number().int().nonnegative().nullable(),
    projectsTotal: z.number().int().nonnegative().nullable(),
  }),
  evolution: z.array(z.object({
    month: z.string(),
    members: z.number().int().nonnegative().nullable(),
    applications: z.number().int().nonnegative().nullable(),
    projects: z.number().int().nonnegative().nullable(),
  })),
  geography: z.array(z.object({ country: z.string(), count: z.number().int().nonnegative() })),
  grades: z.array(z.object({ grade: z.string(), count: z.number().int().nonnegative() })),
  funnel: z.object({
    members: z.number().int().nonnegative().nullable(),
    applications: z.number().int().nonnegative().nullable(),
    pending: z.number().int().nonnegative().nullable(),
    accepted: z.number().int().nonnegative().nullable(),
    refused: z.number().int().nonnegative().nullable(),
    stages: z.number().int().nonnegative().nullable(),
  }),
  activity: z.array(activitySchema),
  alerts: z.array(alertSchema),
  ecosystem: z.array(ecosystemSnapshotSchema),
})

export type AdminDashboard = z.infer<typeof dashboardSchema>

export const adminSnapshotSchema = z.object({
  generatedAt: timestamp,
  admin: z.object({
    userId: uuid,
    email: z.string(),
    firstName: z.string(),
    lastName: z.string(),
    role: z.enum(adminRoles),
    permissions: z.array(z.enum(adminPermissions)),
    sessionId: uuid.nullable(),
    sessionExpiresAt: nullableTimestamp,
  }),
  dashboard: dashboardSchema.nullable(),
  kyc: adminKycSnapshotSchema.nullable().optional(),
  members: z.array(memberItemSchema),
  applications: z.array(applicationItemSchema),
  network: z.object({
    members: z.array(networkMemberSchema),
    edges: z.array(z.object({
      sponsorUserId: uuid,
      memberUserId: uuid,
      joinedAt: timestamp,
    })),
  }),
  ecosystem: z.array(ecosystemSnapshotSchema),
  learning: z.object({
    formations: z.array(z.object({
      id: uuid,
      title: z.string(),
      description: z.string(),
      courseBody: z.string(),
      publishedAt: timestamp,
      withdrawnAt: nullableTimestamp,
      enrolledCount: z.number().int().nonnegative(),
    })),
    enrollmentsCount: z.number().int().nonnegative(),
    exercises: z.array(z.object({
      id: uuid,
      portal: z.enum(['save', 'sci-di']),
      exerciseType: z.string(),
      title: z.string(),
      publishedAt: timestamp,
      withdrawnAt: nullableTimestamp,
      submissionsCount: z.number().int().nonnegative(),
      evaluationsCount: z.number().int().nonnegative(),
    })),
    resources: z.array(z.object({
      id: uuid,
      portal: z.enum(['save', 'sci-di']),
      title: z.string(),
      body: z.string(),
      publishedAt: timestamp,
      withdrawnAt: nullableTimestamp,
    })),
    announcements: z.array(z.object({
      id: uuid,
      title: z.string(),
      body: z.string(),
      publishedAt: timestamp,
      withdrawnAt: nullableTimestamp,
    })),
  }).nullable(),
  projects: z.array(z.object({
    id: uuid,
    title: z.string(),
    category: z.string(),
    description: z.string(),
    objectives: z.string(),
    createdAt: timestamp,
    updatedAt: timestamp,
    owner: z.object({
      userId: uuid,
      humanetId: z.string(),
      firstName: z.string(),
      lastName: z.string(),
    }),
    tasksTotal: z.number().int().nonnegative(),
    tasksDone: z.number().int().nonnegative(),
    milestones: z.array(z.object({
      id: uuid,
      title: z.string(),
      dueDate: z.string().nullable(),
      status: z.string(),
    })),
  })),
  finance: z.object({
    configured: z.boolean(),
    transactions: z.array(z.record(z.string(), z.unknown())),
    commissions: z.array(z.record(z.string(), z.unknown())),
    reason: z.string(),
  }).nullable(),
  ai: z.object({
    configured: z.boolean(),
    reason: z.string(),
  }).nullable(),
  admins: z.array(z.object({
    userId: uuid,
    email: z.string(),
    firstName: z.string(),
    lastName: z.string(),
    role: z.enum(adminRoles),
    active: z.boolean(),
    createdAt: timestamp,
    updatedAt: timestamp,
    lastLoginAt: nullableTimestamp,
  })),
  sessions: z.array(z.object({
    id: uuid,
    userId: uuid,
    email: z.string(),
    name: z.string(),
    createdAt: timestamp,
    lastSeenAt: timestamp,
    expiresAt: timestamp,
    revokedAt: nullableTimestamp,
    current: z.boolean(),
  })),
  audit: z.array(z.object({
    id: z.union([z.number(), z.string()]),
    action: z.string(),
    resourceType: z.string(),
    resourceId: z.string().nullable(),
    outcome: z.enum(['success', 'denied', 'failure']),
    details: z.record(z.string(), z.unknown()),
    occurredAt: timestamp,
    actorName: z.string(),
    actorEmail: z.string().nullable(),
  })),
  settings: z.object({
    portalOpen: z.boolean(),
    termsVersion: z.string().nullable(),
    privacyVersion: z.string().nullable(),
    termsUrl: z.string().nullable(),
    privacyUrl: z.string().nullable(),
    signingKeyConfigured: z.boolean(),
    mfaConfigured: z.boolean(),
    notificationsConfigured: z.boolean(),
    reportAutomationConfigured: z.boolean(),
  }).nullable(),
})

export type AdminSnapshot = z.infer<typeof adminSnapshotSchema>

const adminNote = z.string().trim().min(1, 'Le texte est requis.').max(1500, 'Le texte est trop long.')
const adminTitle = z.string().trim().min(1, 'Le titre est requis.').max(160, 'Le titre est trop long.')

export const adminCommandSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('member-suspend'), userId: uuid, reason: z.string().trim().max(300).optional() }),
  z.strictObject({ kind: z.literal('member-reactivate'), userId: uuid }),
  z.strictObject({ kind: z.literal('application-status'), userId: uuid, status: applicationStatus }),
  z.strictObject({ kind: z.literal('application-note'), userId: uuid, body: adminNote }),
  z.strictObject({ kind: z.literal('access-change'), userId: uuid, portal: portalName, granted: z.boolean() }),
  z.strictObject({ kind: z.literal('stage-change'), userId: uuid, stage: z.number().int().min(1).max(11), validated: z.boolean() }),
  z.strictObject({ kind: z.literal('resource-publish'), portal: z.enum(['save', 'sci-di']), title: adminTitle, body: adminNote }),
  z.strictObject({ kind: z.literal('resource-withdraw'), resourceId: uuid }),
  z.strictObject({ kind: z.literal('announcement-publish'), title: adminTitle, body: adminNote }),
  z.strictObject({ kind: z.literal('announcement-withdraw'), announcementId: uuid }),
  z.strictObject({ kind: z.literal('admin-grant'), email: z.email('Indiquez une adresse électronique valide.').transform((value) => value.trim().toLowerCase()), role: z.enum(adminRoles) }),
  z.strictObject({
    kind: z.literal('admin-update'),
    userId: uuid,
    role: z.enum(adminRoles).optional(),
    active: z.boolean().optional(),
  }),
  z.strictObject({ kind: z.literal('session-revoke'), sessionId: uuid }),
  z.strictObject({
    kind: z.literal('network-sponsor-correct'),
    memberId: uuid,
    sponsorId: uuid.nullable(),
    reason: z.string().trim().min(3, 'Indiquez un motif de correction (3 caractères minimum).').max(500, 'Le motif est trop long (500 caractères maximum).'),
  }),
])

export type AdminCommand = z.infer<typeof adminCommandSchema>

export const adminSessionSchema = z.object({
  sessionId: uuid,
  expiresAt: timestamp,
  admin: z.object({
    userId: uuid,
    email: z.string(),
    firstName: z.string(),
    lastName: z.string(),
    role: z.enum(adminRoles),
    permissions: z.array(z.enum(adminPermissions)),
  }),
})

export type AdminSession = z.infer<typeof adminSessionSchema>
