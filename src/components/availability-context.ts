import { createContext, useContext } from 'react'

export interface Notice {
  title: string
  description: string
}

type ShowNotice = (notice: Notice) => void

export const AvailabilityContext = createContext<ShowNotice | null>(null)

export function useAvailability() {
  const showNotice = useContext(AvailabilityContext)
  if (!showNotice) {
    throw new Error('Le contexte de disponibilité est absent.')
  }
  return showNotice
}
