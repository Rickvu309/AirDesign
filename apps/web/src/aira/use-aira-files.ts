import { useEffect, useRef, useState } from "react"
import { airaCopy } from "@/copy/aira-copy"
import { readAttachments, type Attachment } from "@/aira/aira-attachments"

export function useAiraFiles(start: readonly Attachment[], focus: () => void) {
  const [files, setFiles] = useState(start)
  const [reading, setReading] = useState(false)
  const [error, setError] = useState<string>()
  const pending = useRef<ReturnType<typeof readAttachments> | null>(null)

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

  async function attach(picked: readonly File[], allowed: boolean) {
    if (picked.length === 0 || pending.current !== null || !allowed) return
    setReading(true)
    setError(undefined)
    focus()
    const read = readAttachments(files, picked)
    pending.current = read
    const { files: next, refusal } = await read
    if (pending.current !== read) return
    pending.current = null
    setFiles(next)
    setError(refusal === undefined ? undefined : airaCopy.fileRefusal[refusal])
    setReading(false)
  }

  return { files, reading, error, setError, settled: () => pending.current === null, clear, remove, attach }
}
