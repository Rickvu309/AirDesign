import { type DeckValues, type Node, propOf, type Theme, type Variables } from "@airdesign/doom"

import { variablesOf } from "../variables/index.js"

export function roomOfLayer(node: Node | undefined): { readonly w?: number; readonly h?: number } {
  const box = propOf(node, "box")
  if (box === undefined) return {}
  return propOf(node, "sizing")?.h === "hug" ? { w: box.w } : { w: box.w, h: box.h }
}

export function limitOf(fills: unknown, variables: Variables) {
  const [w, h, name] =
    fills === "slide"
      ? ["layout.slide.w", "layout.slide.h", "the slide"]
      : ["layout.region.body.w", "layout.region.body.h", "a slide's body"]
  return { w: Number(variables[w]), h: Number(variables[h]), name }
}

type Placed = {
  readonly theme: Theme
  readonly size: { readonly w: number; readonly h: number }
  readonly values?: DeckValues | undefined
}

export function pastBody<D extends Placed>(
  fills: unknown,
  room: { readonly h?: number },
  deck: D,
): D & { readonly past?: number } {
  const body = limitOf(fills, variablesOf(deck.theme, deck.size, deck.values))
  return room.h !== undefined && room.h > body.h ? { ...deck, past: room.h } : deck
}
