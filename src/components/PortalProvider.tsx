import { useEffect, useState, type ReactNode } from 'react'

import { PortalContext, type PortalState } from '@/components/portal-context'
import { getPortalConfiguration } from '@/lib/portal-api'

export function PortalProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<PortalState>({ loading: true })

  useEffect(() => {
    const controller = new AbortController()
    getPortalConfiguration(controller.signal)
      .then((configuration) => setState({ loading: false, configuration }))
      .catch(() => {
        if (!controller.signal.aborted) {
          setState({ loading: false, configuration: { available: false, reason: 'unavailable' } })
        }
      })
    return () => controller.abort()
  }, [])

  return <PortalContext.Provider value={state}>{children}</PortalContext.Provider>
}
