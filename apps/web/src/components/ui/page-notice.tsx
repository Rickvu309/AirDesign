import type { CSSProperties } from "react"
import { toast } from "@/components/ui/toast"
import { productCopy } from "@/copy/product-copy"
import { Toaster } from "@/components/ui/sonner"
import { ActionPill, type NoticeText } from "@/components/ui/action-pill"

export type ToastId = string | number

export const pageToastWidth = "min(26.25rem, calc(100vw - 32px))"
const fitToastOptions = {
  unstyled: true,
  style: { left: 0, right: 0, pointerEvents: "none" as const },
}

export function PageToaster() {
  return (
    <Toaster
      position="top-center"
      offset={12}
      style={{ "--width": pageToastWidth } as CSSProperties}
      className="md:translate-x-[calc(var(--decks-sidebar-width)/2)]"
    />
  )
}

const failures = new Map<string, ToastId>()

export function settle(key: string) {
  const shown = failures.get(key)
  if (shown === undefined) return
  failures.delete(key)
  toast.dismiss(shown)
}

export function showFailed(key: string, text: NoticeText, retry: () => void, over?: ToastId) {
  settle(key)
  const shown = toast.notice(
    (_, close) => <ActionPill text={text} action={productCopy.payTryAgain} onAct={retry} onClose={close} error />,
    {
      ...(over === undefined ? {} : { id: over }),
    },
  )
  failures.set(key, shown)
}

export function showStatus(text: NoticeText, id?: ToastId, duration = Number.POSITIVE_INFINITY) {
  return toast.custom(
    (shown) => (
      <div className="flex justify-center">
        <ActionPill
          text={text}
          onClose={typeof text === "string" || !Number.isFinite(duration) ? undefined : () => toast.dismiss(shown)}
        />
      </div>
    ),
    { ...fitToastOptions, ...(id === undefined ? {} : { id }), duration },
  )
}
