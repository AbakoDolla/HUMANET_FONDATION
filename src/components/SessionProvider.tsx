import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'

import { getMember } from '@/lib/portal-api'

export type SessionStatus = 'loading' | 'signed-in' | 'signed-out'

type SessionContextValue = {
  status: SessionStatus
  refresh: () => Promise<SessionStatus>
  markSignedIn: () => void
  markSignedOut: () => void
}

const SessionContext = createContext<SessionContextValue>({
  status: 'loading',
  refresh: async () => 'signed-out',
  markSignedIn: () => {},
  markSignedOut: () => {},
})

export function SessionProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<SessionStatus>('loading')

  const refresh = useCallback(async () => {
    try {
      await getMember()
      setStatus('signed-in')
      return 'signed-in' as const
    } catch {
      setStatus('signed-out')
      return 'signed-out' as const
    }
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const markSignedIn = useCallback(() => setStatus('signed-in'), [])
  const markSignedOut = useCallback(() => setStatus('signed-out'), [])

  const value = useMemo(
    () => ({ status, refresh, markSignedIn, markSignedOut }),
    [status, refresh, markSignedIn, markSignedOut],
  )

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
}

export function useSession() {
  return useContext(SessionContext)
}
