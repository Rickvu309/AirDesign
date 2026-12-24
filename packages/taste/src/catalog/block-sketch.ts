import type { DeckValues, ProductSize, Props, Theme } from "@airdesign/doom"

import { kitFor } from "../parts/index.js"
import { variablesOf } from "../variables/index.js"
import { definitionOf, savedProps } from "./block-lookup.js"

export const propsAt = (origin: Props["origin"]): Readonly<Record<string, unknown>> => {
  const definition = definitionOf(origin.block)
  return definition.propsOf(savedProps(definition, origin))
}

export function sketchAt(
  origin: Props["origin"],
  deck: { readonly theme: Theme; readonly size: ProductSize; readonly values?: DeckValues | undefined },
  frame: { readonly w: number; readonly h: number; readonly rough?: boolean; readonly drawn?: unknown },
) {
  const definition = definitionOf(origin.block)
  const kit = kitFor(definition, { theme: deck.theme, variables: variablesOf(deck.theme, deck.size, deck.values) })
  return definition.sketchOf?.(savedProps(definition, origin), kit, deck.theme, frame)
}

export function drawingAt(origin: Props["origin"], quality: "drag" | "view" | "print"): unknown {
  const definition = definitionOf(origin.block)
  return definition.drawOf?.(savedProps(definition, origin), quality)
}

export function keptDrawing(origin: Props["origin"], drawn: unknown): void {
  definitionOf(origin.block).keep?.(drawn)
}
