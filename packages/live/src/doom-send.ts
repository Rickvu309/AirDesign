import type { DeckId, DoomLanded } from "@airdesign/catalog"
import { nextAfter, sendable, type Queued } from "./doom-queue.js"
import type { DoomRemote } from "./doom-remote.js"

export const judged = (answer: DoomLanded): boolean =>
  answer.ok || answer.refusal === "edit" || answer.refusal === "size" || answer.refusal === "field"

export function senderOf(remote: DoomRemote, deck: DeckId, reworks: (once: string) => boolean) {
  let takesNext = false
  let several = false
  return {
    send(queue: readonly Queued[]): Promise<DoomLanded> {
      const next = takesNext ? nextAfter(queue, reworks) : []
      takesNext = false
      several = next.length > 0
      return remote.edit({ deck, edit: sendable(queue[0]!), ...(several && { next }) })
    },
    undecided(answer: DoomLanded): boolean {
      takesNext = answer.ok && answer.next === true
      return !answer.ok && several
    },
  }
}
