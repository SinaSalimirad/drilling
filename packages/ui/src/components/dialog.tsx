import { Dialog as BaseDialog } from "@animate-ui/react/primitives/base-ui/dialog"
import { X } from "lucide-react"

export function Dialog({
  title,
  initialFocus,
  children,
  onClose,
}: {
  title: string
  initialFocus?: React.RefObject<HTMLElement | null>
  children: React.ReactNode
  onClose: () => void
}) {
  return (
    <BaseDialog.Root
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <BaseDialog.Portal>
        <BaseDialog.Backdrop className="fixed inset-0 z-40 bg-foreground/25" />
        <BaseDialog.Popup
          initialFocus={initialFocus}
          className="fixed top-[16dvh] left-1/2 z-50 max-h-[75dvh] w-[min(94vw,30rem)] -translate-x-1/2 overflow-auto rounded-lg border bg-card p-5 text-sm shadow-lg"
        >
          <div className="mb-4 flex items-center justify-between">
            <BaseDialog.Title className="font-semibold text-base">{title}</BaseDialog.Title>
            <BaseDialog.Close aria-label="Close dialog" className="rounded-md p-1 hover:bg-muted">
              <X size={18} />
            </BaseDialog.Close>
          </div>
          {children}
        </BaseDialog.Popup>
      </BaseDialog.Portal>
    </BaseDialog.Root>
  )
}
