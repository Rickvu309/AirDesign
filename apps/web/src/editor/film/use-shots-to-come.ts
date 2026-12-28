import { useState } from "react"
import type { AiraNow } from "@/aira/aira-remote"

export function useShotsToCome(blank: boolean, talk: Pick<AiraNow, "count" | "making"> | null): boolean {
  const asked = talk?.count ?? 0
  const [first, setFirst] = useState(0)
  if (blank && asked !== first) setFirst(asked)
  if (!blank && first !== 0 && talk !== null && talk.making !== true) setFirst(0)
  return !blank && asked === first && talk?.making === true
}
