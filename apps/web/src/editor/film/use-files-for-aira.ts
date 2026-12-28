import { useEffect, useRef } from "react"
import { toast } from "@/components/ui/toast"
import { filmCopy } from "@/copy/film-copy"

export function useFilesForAira(working: boolean, give: (files: readonly File[]) => void) {
  const later = useRef<readonly File[]>([])
  const latest = useRef(give)
  useEffect(() => {
    latest.current = give
  })
  useEffect(() => {
    if (working || later.current.length === 0) return
    const files = later.current
    later.current = []
    latest.current(files)
  }, [working])
  return (files: readonly File[]) => {
    if (files.length === 0) return
    if (!working) return give(files)
    later.current = [...later.current, ...files]
    toast.refusal(filmCopy.start.later)
  }
}
