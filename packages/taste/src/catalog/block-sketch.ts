import type { DeckValues, Props, Theme } from "@airdesign/doom"

import { kitFor } from "../parts/index.js"
import { variablesOf } from "../variables/index.js"
import { definitionOf } from "./block-lookup.js"

export const propsAt = (origin: Props["origin"]): Readonly<Record<string, unknown>> =>
  definitionOf(origin.block).propsOf(origin.props)

export function sketchAt(
  origin: Props["origin"],
  deck: { readonly theme: Theme; readonly size: Props["size"]; readonly values?: DeckValues | undefined },
  frame: { readonly w: number; readonly h: number; readonly rough?: boolean },
) {
  const definition = definitionOf(origin.block)
  const kit = kitFor(definition, { theme: deck.theme, variables: variablesOf(deck.theme, deck.size, deck.values) })
  return definition.sketchOf?.(origin.props, kit, deck.theme, frame)
}
