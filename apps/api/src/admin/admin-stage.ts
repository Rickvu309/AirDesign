import type { AdminStage } from "@airdesign/catalog"

import { needWindows } from "./admin-needs.js"

const newFor = 7 * 86_400_000

type StageFacts = {
  readonly now: number
  readonly signedUp: Date | null
  readonly lastActive: Date | null
  readonly madeDeck: boolean
}

export function stageOf({ now, signedUp, lastActive, madeDeck }: StageFacts): AdminStage {
  const since = (at: Date | null) => (at === null ? Number.POSITIVE_INFINITY : now - at.getTime())
  if (!madeDeck) return since(signedUp) < needWindows.settleIn ? "new" : "never-started"
  if (since(lastActive) >= needWindows.quietAfter) return "quiet"
  return since(signedUp) < newFor ? "new" : "active"
}
