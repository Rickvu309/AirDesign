import { type RefObject, useEffect, useRef } from "react"
import type { AiraRemote } from "@/aira/aira-remote"
import { toast } from "@/components/ui/toast"
import { filmCopy } from "@/copy/film-copy"
import { typing } from "@/lib/composing"
import { useLatestCallback } from "../slide-list/index"

export function useFilesForAira(working: boolean, remote: RefObject<AiraRemote | null>, open: () => void) {
  const later = useRef<readonly File[]>([])
  const give = useLatestCallback((files: readonly File[], quiet: boolean) => {
    if (!quiet) open()
    remote.current?.attach(files)
    if (!quiet) remote.current?.focus()
  })
  useEffect(() => {
    if (working || later.current.length === 0) return
    const files = later.current
    later.current = []
    give(files, typing(document.activeElement))
  }, [working, give])
  return useLatestCallback((files: readonly File[], late: boolean = false) => {
    if (files.length === 0) return
    if (!working) return give(files, late && typing(document.activeElement))
    later.current = [...later.current, ...files]
    toast.refusal(filmCopy.start.later)
  })
}
