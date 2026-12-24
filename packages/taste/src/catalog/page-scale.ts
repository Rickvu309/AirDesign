import type { DeckValues, ProblemRules, ProductSize, Theme, Variables } from "@airdesign/doom"

import type { Room } from "../families/kit/index.js"
import { blockRulesOf, rulesDrawnAt } from "../problem-rules.js"
import { BlockPropertyError, BuildBudgetError, searchApart } from "../tree/index.js"
import { nearestPage, pageLook, type PageLook, variablesOf } from "../variables/index.js"
import type { Placed } from "./block-room.js"
import type { definitions } from "./block-list.js"

export type Drawing = { readonly look?: PageLook; readonly rules?: ProblemRules }

export type Deck = {
  readonly theme: Theme
  readonly size: ProductSize
  readonly values?: DeckValues | undefined
  readonly free?: number
  readonly top?: boolean
  readonly past?: number
} & Drawing

export const variablesIn = ({ look, theme, size, values }: Placed & Drawing): Variables =>
  look?.variables ?? variablesOf(theme, size, values)

export function scalesFor(definition: (typeof definitions)[number], size: Placed["size"]) {
  if (size.product !== "page" || definition.sketchOf !== undefined) return []
  const { format, grown } = nearestPage(size)
  return format.blockScales.map((scale) => scale * grown)
}

export function atScale<D extends Placed>(deck: D, scale: number): D & Required<Drawing> {
  const look = pageLook(deck.theme, deck.size, deck.values, scale)
  const across = Object.fromEntries(
    Object.entries(deck).map(([name, value]) => [name, typeof value === "number" ? value / scale : value]),
  )
  const rules = rulesDrawnAt(blockRulesOf(deck.size), scale)
  return { ...deck, ...across, theme: look.theme, size: look.size, look, rules }
}

export const roomAt = ({ w, h }: Room, scale: number): Room => ({
  ...(w === undefined ? {} : { w: w / scale }),
  ...(h === undefined ? {} : { h: h / scale }),
})

export const largestThatFits = <T>(draws: readonly (() => T)[]): T | undefined =>
  searchApart(() => {
    for (const draw of draws) {
      try {
        return draw()
      } catch (error) {
        if (!(error instanceof BlockPropertyError) || error instanceof BuildBudgetError) throw error
      }
    }
    return undefined
  }, undefined)
