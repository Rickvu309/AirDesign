import { useEffect, useRef, useState } from "react"
import { airaCopy } from "@/copy/aira-copy"
import { typing } from "@/lib/composing"
import { readAttachments, type Attachment } from "@/aira/aira-attachments"

export function useAiraFiles(start: readonly Attachment[], focus: () => void) {
  const [files, setFiles] = useState(start)
  const [reading, setReading] = useState(false)
  const [error, setError] = useState<string>()
  const pending = useRef<object | null>(null)
  const later = useRef<(File | Attachment)[]>([])

  useEffect(
    () => () => {
      pending.current = null
    },
    [],
  )

  function clear() {
    pending.current = null
    setFiles([])
    setReading(false)
    setError(undefined)
  }

  function remove(index: number) {
    setFiles((before) => before.filter((_, at) => at !== index))
    setError(undefined)
    focus()
  }

  function forget(origins: readonly File[]) {
    setFiles((before) => before.filter(({ origin }) => origin === undefined || !origins.includes(origin)))
    setError(undefined)
    focus()
  }

  async function attach(picked: readonly (File | Attachment)[], allowed: boolean, kept = false) {
    if (picked.length === 0 || !allowed) return
    if (pending.current !== null) {
      if (kept) later.current.push(...picked)
      return
    }
    const turn = {}
    pending.current = turn
    later.current = []
    setReading(true)
    setError(undefined)
    if (!typing(document.activeElement)) focus()
    let next = files
    let refusal: Awaited<ReturnType<typeof readAttachments>>["refusal"]
    for (let more: typeof picked = picked; more.length > 0; more = later.current.splice(0)) {
      const read = await readAttachments(next, more)
      if (pending.current !== turn) return
      next = read.files
      refusal ??= read.refusal
    }
    pending.current = null
    setFiles(next)
    const full = refusal === "budget" || refusal === "count" || refusal === "type"
    setError(
      refusal === undefined
        ? undefined
        : kept && full
          ? airaCopy.photosKept(next.length)
          : airaCopy.fileRefusal[refusal],
    )
    setReading(false)
  }

  return {
    files,
    reading,
    error,
    setError,
    settled: () => pending.current === null,
    giveBack: (back: readonly Attachment[]) => setFiles((now) => (now.length > 0 ? now : back)),
    clear,
    remove,
    forget,
    attach,
  }
}
