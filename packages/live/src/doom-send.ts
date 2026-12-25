import type { DeckId, DoomLanded } from "@airdesign/catalog"
import { nextAfter, sendable, type Queued } from "./doom-queue.js"
import type { DoomRemote } from "./doom-remote.js"

export function senderOf(remote: DoomRemote, deck: DeckId, reworks: (once: string) => boolean) {
  let takesNext = false
  return async (queue: readonly Queued[]): Promise<DoomLanded | "alone"> => {
    const next = takesNext ? nextAfter(queue, reworks) : []
    takesNext = false
    const answer = await remote.edit({ deck, edit: sendable(queue[0]!), ...(next.length > 0 && { next }) })
    if (!answer.ok && next.length > 0) return "alone"
    takesNext = answer.ok && answer.next === true
    return answer
  }
}
