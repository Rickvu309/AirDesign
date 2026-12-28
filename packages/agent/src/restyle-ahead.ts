import * as doom from "@airdesign/doom"
import { restyleSteps } from "@airdesign/taste"

import { charged, handBackIfDrawn, unlessRefused } from "./call-budget.js"
import { handBack } from "./hand-back.js"

type Look = Parameters<NonNullable<doom.PlacementRules["restyle"]>>[1]
type Rebuild = Extract<doom.Intent, { op: "rebuild" }>
export type Ahead = { drawn?: { readonly fold: doom.Doom; readonly look: Look; readonly rebuilds: readonly Rebuild[] } }

export class RestyleAhead extends Error {
  readonly fold: doom.Doom
  readonly look: Look
  constructor(fold: doom.Doom, look: Look) {
    super("restyle the deck's blocks before the edit")
    this.fold = fold
    this.look = look
  }
}

export const restyledFrom =
  (ahead: Ahead): NonNullable<doom.PlacementRules["restyle"]> =>
  (fold, look) => {
    const { drawn } = ahead
    if (drawn !== undefined && drawn.fold === fold && doom.sameValue(drawn.look, look)) return drawn.rebuilds
    throw new RestyleAhead(fold, look)
  }

function grownAhead(theme: doom.Theme, { base, next }: Rebuild): void {
  for (const piece of [base, next])
    try {
      doom.grownTree(theme, piece)
    } catch {
      return
    }
}

export async function restyleAhead(ahead: Ahead, { fold, look }: RestyleAhead): Promise<void> {
  const rebuilds: Rebuild[] = []
  const { theme } = doom.deckOf(fold)
  for (const rebuild of restyleSteps(fold, look)) {
    await handBackIfDrawn()
    await handBack()
    if (rebuild === undefined) continue
    rebuilds.push(rebuild)
    charged(() => grownAhead(theme, rebuild))
    await handBackIfDrawn()
    await handBack()
  }
  unlessRefused()
  ahead.drawn = { fold, look, rebuilds }
}
