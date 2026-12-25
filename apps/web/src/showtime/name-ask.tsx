import { useId, useLayoutEffect, useRef, useState } from "react"
import { accountNameLimit } from "@airdesign/catalog"
import { saveAccountName } from "@/account/save-account-name"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { accountCopy } from "@/copy/account-copy"
import { showtimeCopy } from "@/copy/showtime-copy"

const roomy = 11
const widest = 1.55

export function NameAsk({
  onTyped,
  onSaved,
}: {
  readonly onTyped: (name: string) => void
  readonly onSaved: (name: string) => void
}) {
  const id = useId()
  const field = useRef<HTMLInputElement>(null)
  const [name, setName] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  useLayoutEffect(() => {
    const input = field.current
    if (input === null) return
    input.style.fontSize = name.length > roomy ? `${String((input.clientWidth / name.length) * widest)}px` : ""
  }, [name])
  async function save() {
    setBusy(true)
    setError("")
    const saved = await saveAccountName(name)
    setBusy(false)
    if (saved.ok) return onSaved(saved.name)
    setError(saved.why === "invalid" ? accountCopy.nameInvalid : accountCopy.nameFailed)
    field.current?.focus()
  }
  return (
    <form
      className="showtime-welcome"
      onSubmit={(event) => {
        event.preventDefault()
        if (!busy) void save()
      }}
    >
      <label htmlFor={id}>{showtimeCopy.welcome}</label>
      <Input
        ref={field}
        id={id}
        name="name"
        autoComplete="name"
        autoFocus
        maxLength={accountNameLimit}
        placeholder={showtimeCopy.yourName}
        value={name}
        readOnly={busy}
        aria-invalid={error !== ""}
        aria-describedby={`${id}-error`}
        onChange={(event) => {
          setName(event.target.value)
          setError("")
          onTyped(event.target.value)
        }}
      />
      <p id={`${id}-error`} role="alert">
        {error}
      </p>
      <Button type="submit" variant="signature" size="lg" aria-busy={busy}>
        {showtimeCopy.enter}
      </Button>
    </form>
  )
}
