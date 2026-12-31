import type { AdminCommand } from '@/lib/admin-schema'

export type RunAdminCommand = (command: AdminCommand) => Promise<boolean>
