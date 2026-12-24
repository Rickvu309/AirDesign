import type { DeckId, DoomRefusal } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"

import type { editDoom, openDoom } from "./doom-deck.js"

export const refusal = (kind: Exclude<DoomRefusal["refusal"], "edit">): DoomRefusal => ({ ok: false, refusal: kind })

type Answered = Awaited<ReturnType<typeof openDoom>> | Awaited<ReturnType<typeof editDoom>>

export function decoded(answer: Answered): DoomRefusal | undefined {
  if (answer.ok) return undefined
  if (answer.refusal === "edit") {
    const { ok: _ok, refusal: _refusal, ...refused } = answer
    return { ok: false, refusal: "edit", ...refused }
  }
  return { ok: false, refusal: answer.refusal }
}

export function opened(deck: DeckId, answer: Awaited<ReturnType<typeof openDoom>>) {
  const unread = decoded(answer)
  if (unread !== undefined || !answer.ok) return unread ?? refusal("payload")
  const fold = doom.readFold(answer.fold)
  return fold === undefined ? refusal("payload") : ({ ok: true, deck, rev: answer.rev, fold } as const)
}
