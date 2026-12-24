import { useId, useRef, useState } from "react"
import { Input } from "@/components/ui/input"
import { productCopy } from "@/copy/product-copy"
import { composing } from "@/lib/composing"

export type TitleReading = { readonly ok: true; readonly name: string } | { readonly ok: false; readonly words: string }

export function TitleField({
  name,
  read,
  onTyped,
  onDone,
}: {
  readonly name: string
  readonly read: (text: string) => TitleReading
  readonly onTyped: (field: HTMLInputElement) => void
  readonly onDone: (name: string | undefined, returnFocus: boolean) => void
}) {
  const [draft, setDraft] = useState(name)
  const [refused, setRefused] = useState<string>()
  const words = useId()
  const done = useRef(false)

  function finish(next: string | undefined, returnFocus: boolean) {
    if (done.current) return
    done.current = true
    onDone(next, returnFocus)
  }

  return (
    <div data-wall-title-field>
      <Input
        variant="editable-label"
        autoFocus
        aria-label={`${productCopy.rename}: ${name}`}
        aria-invalid={refused !== undefined}
        aria-describedby={refused === undefined ? undefined : words}
        value={draft}
        onFocus={(event) => event.currentTarget.select()}
        onChange={(event) => {
          setDraft(event.currentTarget.value)
          setRefused(undefined)
          onTyped(event.currentTarget)
        }}
        onBlur={(event) => {
          const reading = read(event.currentTarget.value)
          finish(reading.ok ? reading.name : undefined, false)
        }}
        onKeyDown={(event) => {
          event.stopPropagation()
          if (composing(event)) return
          if (event.key === "Escape") {
            event.preventDefault()
            finish(undefined, true)
          }
          if (event.key !== "Enter") return
          event.preventDefault()
          const reading = read(event.currentTarget.value)
          if (reading.ok) finish(reading.name, true)
          else setRefused(reading.words)
        }}
        className="h-7"
      />
      {refused === undefined ? null : (
        <p id={words} role="alert" className="text-danger-text">
          {refused}
        </p>
      )}
    </div>
  )
}
