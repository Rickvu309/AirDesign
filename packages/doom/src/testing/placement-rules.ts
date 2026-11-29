import type { VariablesOf } from "../bound.js"
import type { Defaults, PlacementRules } from "../placement-rules.js"

export const defaults: Defaults = {
  gap: 24,
  cellGap: 28,
  margin: 120,
  cardRadius: 16,
  iconSide: 96,
  lineWeight: 3,
  strokeWeight: 2,
  shadowOpacity: 0.3,
  headerRule: { weight: 2, ink: { kind: "solid", color: { var: "text" } } },
  rowRule: { weight: 1, ink: { kind: "solid", color: { var: "text", tint: 0.85 } } },
}

export const restyledFont = "Lora"

export const variables: VariablesOf = (theme, size) => {
  const restyled = theme.fonts.heading === restyledFont
  return {
    "radius.card": restyled ? 4 : 16,
    "gap.group": restyled ? 32 : 24,
    "stroke.thin": restyled ? 3 : 2,
    "opacity.200": restyled ? 0.3 : 0.2,
    "radius.small": 4,
    "layout.margin.side": size.w === 1920 ? 120 : 96,
    "layout.region.body.w": size.w === 1920 ? 1680 : 1248,
  }
}

export const placement: PlacementRules = {
  defaults: () => defaults,
  variables,
  smallestFreeShare: { w: 0.1, h: 0.05 },
  edgeShare: 1 / 13.5,
  freeMarginShare: 0.04,
  strokeReachShare: 0.02,
  iconStrokeDivisor: 12,
  table: {
    name: "Grid",
    ruleName: "Rule",
    totalRow: /^(?:grand\s+)?total\b/iu,
  },
}
