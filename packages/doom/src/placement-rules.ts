import type { VariablesOf } from "./bound.js"
import type { Paint, Px } from "./paint.js"
import type { Theme } from "./theme.js"

export type RuleLook = { readonly weight: Px; readonly ink: Paint }

export type Defaults = {
  readonly gap: Px
  readonly cellGap: Px
  readonly margin: Px
  readonly cardRadius: Px
  readonly iconSide: Px
  readonly lineWeight: Px
  readonly strokeWeight: Px
  readonly shadowOpacity: number
  readonly headerRule: RuleLook
  readonly rowRule: RuleLook
}

export type PlacementRules = {
  readonly defaults: (theme: Theme, size: { readonly w: Px; readonly h: Px }) => Defaults
  readonly variables: VariablesOf
  readonly smallestFreeShare: { readonly w: number; readonly h: number }
  readonly edgeShare: number
  readonly freeMarginShare: number
  readonly strokeReachShare: number
  readonly iconStrokeDivisor: number
  readonly table: {
    readonly name: string
    readonly ruleName: string
    readonly totalRow: RegExp
  }
}
