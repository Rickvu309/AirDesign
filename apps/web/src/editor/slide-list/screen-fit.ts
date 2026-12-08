import { useSyncExternalStore } from "react"

export const compactQuery = "(width < 80rem)"
export const fingerQuery = "(pointer: coarse)"

function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (changed) => {
      const list = window.matchMedia?.(query)
      list?.addEventListener("change", changed)
      return () => list?.removeEventListener("change", changed)
    },
    () => window.matchMedia?.(query).matches ?? false,
    () => false,
  )
}

export function useCompactEditor(): boolean {
  return useMediaQuery(compactQuery)
}

export function useFingerPointer(): boolean {
  return useMediaQuery(fingerQuery)
}
