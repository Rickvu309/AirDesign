import type { VariablesOf } from "../model/index.js"
import type { DeckLook, ProductSize } from "../model/index.js"
import type { Doom } from "../model/index.js"
import type { Intent } from "./intent-read.js"
import type { Color, Px } from "../model/index.js"
import type { DeckValues, Theme } from "../model/index.js"

export type Defaults = {
  readonly gap: Px
  readonly margin: Px
  readonly body: { readonly y: Px; readonly h: Px }
  readonly margins: { readonly y: Px; readonly h: Px }
  readonly cardRadius: Px
  readonly cardInset: Px
  readonly cardFill: Color
  readonly iconSide: Px
  readonly lineWeight: Px
  readonly strokeWeight: Px
  readonly shadowOpacity: number
}

export type PlacementRules = {
  readonly defaults: (theme: Theme, size: ProductSize, values?: DeckValues) => Defaults
  readonly variables: VariablesOf
  readonly restyle?: (
    doom: Doom,
    look: Pick<DeckLook, "theme" | "size" | "values">,
  ) => Iterable<Extract<Intent, { op: "rebuild" }>>
  readonly olderDrawing?: (saved: string, drawn: string, layer?: string) => boolean
  readonly smallestFreeShare: { readonly w: number; readonly h: number }
  readonly edgeShare: number
  readonly freeMarginShare: number
  readonly strokeReachShare: number
  readonly iconStrokeDivisor: number
}
