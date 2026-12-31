import { useState, type ReactNode } from 'react'

import { AvailabilityContext, type Notice } from '@/components/availability-context'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'

export function AvailabilityProvider({ children }: { children: ReactNode }) {
  const [notice, setNotice] = useState<Notice | null>(null)

  return (
    <AvailabilityContext.Provider value={setNotice}>
      {children}
      <Dialog
        open={notice !== null}
        onOpenChange={(open) => {
          if (!open) setNotice(null)
        }}
      >
        <DialogContent className="availability-dialog">
          <div className="dialog-mark" aria-hidden="true">
            <img src="/assets/logos/humanet.png" alt="" width="640" height="479" />
          </div>
          <DialogHeader>
            <DialogTitle className="availability-title">
              {notice?.title}
            </DialogTitle>
            <DialogDescription className="availability-description">
              {notice?.description}
            </DialogDescription>
          </DialogHeader>
          <Button
            type="button"
            className="button button--primary dialog-button"
            onClick={() => setNotice(null)}
          >
            J’ai compris
          </Button>
        </DialogContent>
      </Dialog>
    </AvailabilityContext.Provider>
  )
}
