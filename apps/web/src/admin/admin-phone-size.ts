import { useMediaQuery } from "@/lib/screen-layout"

const phoneQuery = "(width < 48rem)"

export function usePhone(): boolean {
  return useMediaQuery(phoneQuery)
}
