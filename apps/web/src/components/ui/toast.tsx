import { toast as sonner, type ExternalToast, type ToastT } from "sonner"
import type { ReactNode } from "react"
import { StatusPill } from "@/components/ui/status-pill"

const persistent = { duration: Infinity, closeButton: true, dismissible: true }

const figmaNotice = 3000

let nextId = 0

type ToastId = string | number

const showing = new Map<ToastId, ToastId>()
const named = new Map<ToastId, ToastId>()

function closing(name: ToastId, gone: ToastId) {
  if ((showing.get(name) ?? name) !== gone) return
  const fresh = `${String(name)}/${String(nextId++)}`
  showing.set(name, fresh)
  named.set(fresh, name)
}

function identified(options?: ExternalToast): ExternalToast {
  const revision = nextId++
  const name = options?.id
  const id = name === undefined ? `airdesign-${revision}` : (showing.get(name) ?? name)
  if (name !== undefined && !showing.has(name)) showing.set(name, id)
  const left = (shown: ToastT) => {
    if (name !== undefined) closing(name, shown.id)
  }
  return {
    ...options,
    id,
    testId: `airdesign-toast-${JSON.stringify(name ?? id)}/${revision}`,
    onDismiss(shown) {
      left(shown)
      options?.onDismiss?.(shown)
    },
    onAutoClose(shown) {
      left(shown)
      options?.onAutoClose?.(shown)
    },
  }
}

function dismiss(id?: ToastId) {
  const name = id === undefined ? undefined : (named.get(id) ?? id)
  if (typeof document !== "undefined") {
    for (const element of document.querySelectorAll<HTMLElement>("[data-sonner-toast]")) {
      if (name === undefined || element.dataset.testid?.startsWith(`airdesign-toast-${JSON.stringify(name)}/`)) {
        element.inert = true
        element.setAttribute("aria-hidden", "true")
      }
    }
  }
  if (name === undefined) {
    for (const [each, shown] of showing) closing(each, shown)
    return sonner.dismiss()
  }
  const shown = showing.get(name) ?? name
  closing(name, shown)
  return sonner.dismiss(shown)
}

export const toast = {
  dismiss,
  custom(content: Parameters<typeof sonner.custom>[0], options?: ExternalToast) {
    return sonner.custom(content, identified(options))
  },
  refusal(text: string, options?: ExternalToast) {
    return sonner.custom(
      () => (
        <div className="flex justify-center">
          <div className="pointer-events-auto w-max max-w-full shrink-0">
            <StatusPill layout="message">{text}</StatusPill>
          </div>
        </div>
      ),
      {
        ...identified(options),
        duration: figmaNotice,
        unstyled: true,
        style: { left: 0, right: 0, pointerEvents: "none" },
      },
    )
  },
  notice(content: (id: ToastId, close: () => void) => ReactNode, options?: ExternalToast) {
    return sonner.custom((id) => <div className="flex justify-center">{content(id, () => dismiss(id))}</div>, {
      ...identified(options),
      ...persistent,
      unstyled: true,
      style: { left: 0, right: 0, pointerEvents: "none", ...options?.style },
    })
  },
}
