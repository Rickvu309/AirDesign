import { useEffect, useRef } from "react"
import { Button } from "@/components/ui/button"
import { Popover, PopoverContent } from "@/components/ui/popover"
import { filmTimeCopy as words } from "@/copy/film-time-copy"
import { composing } from "@/lib/composing"

export function Shorter({ onAsk }: { readonly onAsk: () => void }) {
  return (
    <div className="flex flex-col items-start gap-2.5 text-[length:var(--type-dense)]">
      <p>{words.limit}</p>
      <Button type="button" variant="outline" size="sm" onClick={onAsk}>
        {words.askAira}
      </Button>
    </div>
  )
}

export function ShorterNote({
  handle,
  onAsk,
  onClose,
}: {
  readonly handle: HTMLElement | null
  readonly onAsk: () => void
  readonly onClose: () => void
}) {
  const note = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (handle === null) return
    const step = (event: KeyboardEvent) => {
      if (composing(event) || event.key !== "Tab") return
      const button = note.current?.querySelector("button")
      const next = event.target === handle && !event.shiftKey ? button : event.target === button ? handle : undefined
      if (next === undefined || next === null) return
      if (next === button || event.shiftKey) event.preventDefault()
      next.focus()
    }
    const left = ({ target }: FocusEvent) => {
      if (target instanceof Node && target !== handle && note.current?.contains(target) === false) onClose()
    }
    document.addEventListener("keydown", step)
    document.addEventListener("focusin", left)
    return () => {
      document.removeEventListener("keydown", step)
      document.removeEventListener("focusin", left)
    }
  }, [handle, onClose])
  return (
    <Popover open={handle !== null} onOpenChange={(open) => (open ? undefined : onClose())}>
      <PopoverContent
        ref={note}
        data-beside=""
        anchor={handle}
        side="top"
        align="end"
        sideOffset={10}
        initialFocus={false}
        finalFocus={false}
        aria-label={words.limit}
      >
        <Shorter
          onAsk={() => {
            onClose()
            onAsk()
          }}
        />
      </PopoverContent>
    </Popover>
  )
}
