import { useEffect, useEffectEvent, useId, useRef, useState, type RefObject } from "react"
import { Check, Loader2Icon } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogDescription,
  DialogOverlay,
  DialogPopup,
  DialogPortal,
  DialogTitle,
} from "@/components/ui/dialog"
import { feedbackCopy } from "@/copy/feedback-copy"
import { productCopy } from "@/copy/product-copy"
import { shortcutCopy } from "@/copy/shortcut-copy"
import { composing } from "@/lib/composing"
import { feedbackTextLimit, sendFeedback, type FeedbackAnswer, type FeedbackSource } from "./send-feedback"

type FeedbackState = { kind: "editing" } | { kind: "sending" } | FeedbackAnswer
const editing: FeedbackState = { kind: "editing" }

export function FeedbackDialog({
  source,
  onClose,
  returnFocus,
}: {
  source: FeedbackSource
  onClose: () => void
  returnFocus?: RefObject<HTMLButtonElement | null>
}) {
  const [text, setText] = useState("")
  const [state, setState] = useState<FeedbackState>(editing)
  const inFlight = useRef(false)
  const close = useEffectEvent(onClose)

  useEffect(() => {
    if (state.kind !== "sent") return
    const timer = window.setTimeout(close, 2_000)
    return () => window.clearTimeout(timer)
  }, [state])

  useEffect(() => {
    if (state.kind !== "limit") return
    const timer = window.setTimeout(() => setState(editing), state.retryAt.getTime() - Date.now())
    return () => window.clearTimeout(timer)
  }, [state])

  async function submit() {
    if (inFlight.current || state.kind === "limit" || text.trim() === "") return
    inFlight.current = true
    setState({ kind: "sending" })
    const result = await sendFeedback({ ...source, text })
    inFlight.current = result.kind === "sent"
    setState(result)
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <FeedbackContent
        state={state}
        text={text}
        returnFocus={returnFocus}
        onChange={(next) => {
          setText(next)
          if (state.kind === "failed" || state.kind === "limit") setState(editing)
        }}
        onSubmit={() => void submit()}
      />
    </Dialog>
  )
}

export function FeedbackContent({
  state,
  text,
  onChange,
  onSubmit,
  returnFocus,
}: {
  state: FeedbackState
  text: string
  onChange?: (text: string) => void
  onSubmit?: () => void
  returnFocus?: RefObject<HTMLButtonElement | null> | undefined
}) {
  const id = useId()
  const box = useRef<HTMLTextAreaElement>(null)
  const sending = state.kind === "sending"
  const sent = state.kind === "sent"
  const error =
    state.kind === "limit" ? feedbackCopy.limit(state.retryAt) : state.kind === "failed" ? feedbackCopy.failed : ""
  return (
    <DialogPortal>
      <DialogOverlay variant="dimmed" />
      <DialogPopup data-feedback-dialog variant="form" initialFocus={sent ? false : box} finalFocus={returnFocus}>
        <DialogTitle variant="section" className={sent ? "sr-only" : undefined}>
          {feedbackCopy.title}
        </DialogTitle>
        <div
          role="status"
          className={sent ? "flex min-h-36 flex-col items-center justify-center gap-3 text-center" : "sr-only"}
        >
          {sent && (
            <>
              <span className="flex size-9 items-center justify-center rounded-full bg-muted text-positive-text">
                <Check className="size-4" aria-hidden="true" />
              </span>
              <p className="text-[length:var(--type-section)] leading-5.5 font-semibold">{feedbackCopy.sent}</p>
            </>
          )}
        </div>
        {!sent && (
          <form
            className="mt-5"
            onSubmit={(event) => {
              event.preventDefault()
              onSubmit?.()
            }}
          >
            <label
              htmlFor={id}
              className="block text-[length:var(--type-dense)] leading-[var(--leading-body)] font-medium"
            >
              {feedbackCopy.label}
            </label>
            <textarea
              ref={box}
              id={id}
              data-slot="textarea"
              className="mt-1.5 block w-full resize-y rounded-lg bg-background px-2.5 py-2 text-base leading-[var(--leading-body)] sm:text-sm"
              rows={4}
              maxLength={feedbackTextLimit}
              value={text}
              aria-describedby={`${id}-reply ${id}-error`}
              readOnly={sending}
              onChange={(event) => onChange?.(event.target.value)}
              onKeyDown={(event) => {
                if (composing(event) || event.key !== shortcutCopy.keyNames.Enter || !(event.metaKey || event.ctrlKey))
                  return
                event.preventDefault()
                onSubmit?.()
              }}
            />
            <DialogDescription id={`${id}-reply`} density="dense" className="mt-2">
              {feedbackCopy.reply}
            </DialogDescription>
            <p
              id={`${id}-error`}
              role="alert"
              className={
                error === ""
                  ? "sr-only"
                  : "mt-2 text-[length:var(--type-dense)] leading-[var(--leading-body)] text-danger-text"
              }
            >
              {error}
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <DialogClose render={<Button type="button" size="dialog" variant="outline-field" />}>
                {productCopy.cancel}
              </DialogClose>
              <Button
                type="submit"
                size="dialog"
                disabled={sending || state.kind === "limit" || text.trim() === ""}
                focusableWhenDisabled={sending}
                aria-busy={sending}
                className="min-w-32 gap-1.5"
              >
                {sending && <Loader2Icon aria-hidden="true" className="motion-safe:animate-spin" />}
                {sending ? feedbackCopy.sending : feedbackCopy.send}
              </Button>
            </div>
          </form>
        )}
      </DialogPopup>
    </DialogPortal>
  )
}
