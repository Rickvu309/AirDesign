import type { DeckValues, Props, Theme } from "@airdesign/doom"

import { kitFor } from "../parts/index.js"
import { variablesOf } from "../variables/index.js"
import { definitionOf, savedProps } from "./block-lookup.js"

export const propsAt = (origin: Props["origin"]): Readonly<Record<string, unknown>> => {
  const definition = definitionOf(origin.block)
  return definition.propsOf(savedProps(definition, origin))
}

export function sketchAt(
  origin: Props["origin"],
  deck: { readonly theme: Theme; readonly size: Props["size"]; readonly values?: DeckValues | undefined },
  frame: {
    readonly w: number
    readonly h: number
    readonly rough?: boolean
    readonly between?: { readonly from: Props["origin"]; readonly t: number }
  },
) {
  const definition = definitionOf(origin.block)
  const kit = kitFor(definition, { theme: deck.theme, variables: variablesOf(deck.theme, deck.size, deck.values) })
  const { between, ...size } = frame
  return definition.sketchOf?.(
    savedProps(definition, origin),
    kit,
    deck.theme,
    between === undefined ? size : { ...size, between: { from: savedProps(definition, between.from), t: between.t } },
  )
}
