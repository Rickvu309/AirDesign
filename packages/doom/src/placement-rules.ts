import type { VariablesOf } from "./bound.js"
import type { Px } from "./paint.js"
import type { Theme } from "./theme.js"

export type Defaults = {
  readonly gap: Px
  readonly margin: Px
  readonly body: { readonly y: Px; readonly h: Px }
  readonly cardRadius: Px
  readonly iconSide: Px
  readonly lineWeight: Px
  readonly strokeWeight: Px
  readonly shadowOpacity: number
}

export type PlacementRules = {
  readonly defaults: (theme: Theme, size: { readonly w: Px; readonly h: Px }) => Defaults
  readonly variables: VariablesOf
  readonly smallestFreeShare: { readonly w: number; readonly h: number }
  readonly edgeShare: number
  readonly freeMarginShare: number
  readonly strokeReachShare: number
  readonly iconStrokeDivisor: number
}
