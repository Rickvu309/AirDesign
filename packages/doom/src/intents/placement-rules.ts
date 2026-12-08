import type { VariablesOf } from "../model/bound.js"
import type { DeckLook } from "../model/deck-of.js"
import type { Doom } from "../model/doom.js"
import type { Intent } from "./intent-read.js"
import type { Color, Px } from "../model/paint.js"
import type { Theme } from "../model/theme.js"

export type Defaults = {
  readonly gap: Px
  readonly margin: Px
  readonly body: { readonly y: Px; readonly h: Px }
  readonly cardRadius: Px
  readonly cardInset: Px
  readonly cardFill: Color
  readonly iconSide: Px
  readonly lineWeight: Px
  readonly strokeWeight: Px
  readonly shadowOpacity: number
}

export type PlacementRules = {
  readonly defaults: (theme: Theme, size: { readonly w: Px; readonly h: Px }) => Defaults
  readonly variables: VariablesOf
  readonly restyle?: (
    doom: Doom,
    look: Pick<DeckLook, "theme" | "size">,
  ) => Iterable<Extract<Intent, { op: "rebuild" }>>
  readonly smallestFreeShare: { readonly w: number; readonly h: number }
  readonly edgeShare: number
  readonly freeMarginShare: number
  readonly strokeReachShare: number
  readonly iconStrokeDivisor: number
}
