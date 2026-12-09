import * as doom from "@airdesign/doom"
import { placementRules, startRules } from "@airdesign/taste"
import type { Marks } from "./ledger.js"
import { handsOf, type Hand } from "./rules.js"

const estimate = doom.measureWith({})

export type Called = { readonly edit: doom.Edit; readonly marks: Marks } | string

export type CallBy = Omit<Parameters<typeof doom.intentSession>[1], "placement" | "starts">

export function called(fold: doom.Doom, intents: readonly doom.Intent[], by: CallBy, look: number): Called {
  const session = doom.intentSession(fold, { ...by, placement: placementRules, starts: startRules })
  let hand: readonly Hand[] = []
  for (const [at, intent] of intents.entries()) {
    const was = session.view()
    const stepped = session.step(intent, false).next()
    if (!stepped.done) return "baked"
    if ("refused" in stepped.value) return `refused ${stepped.value.refused}`
    if (at === look) hand = handsOf(was, stepped.value.changedWrites)
  }
  const finished = session.finish(estimate)
  if ("refused" in finished) return `refused ${finished.refused}`
  return { edit: finished.edit, marks: { hand } }
}
