import { useMediaQuery } from "@/lib/screen-layout"

const compactQuery = "(width < 80rem)"
const fingerQuery = "(pointer: coarse)"

export function useCompactEditor(): boolean {
  return useMediaQuery(compactQuery)
}

export function useFingerPointer(): boolean {
  return useMediaQuery(fingerQuery)
}
