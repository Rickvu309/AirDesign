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

export const placement: PlacementRules = {
  defaults: () => defaults,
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
