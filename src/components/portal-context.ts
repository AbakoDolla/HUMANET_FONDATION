import { createContext, useContext } from 'react'

import type { PublicConfiguration } from '@/lib/member-schema'

export type PortalState =
  | { loading: true }
  | { loading: false; configuration: PublicConfiguration }

export const PortalContext = createContext<PortalState>({ loading: true })

export function usePortal() {
  return useContext(PortalContext)
}
