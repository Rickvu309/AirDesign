import { newerBuild } from "@airdesign/catalog"

let stale = false
const listeners = new Set<() => void>()

export const staleBuild = {
  stale: (): boolean => stale,
  subscribe(listener: () => void): () => void {
    listeners.add(listener)
    return () => listeners.delete(listener)
  },
  heard(stamp: string | null): void {
    if (newerBuild(stamp)) staleBuild.mark()
  },
  mark(): void {
    if (stale) return
    stale = true
    for (const listener of listeners) listener()
  },
}
