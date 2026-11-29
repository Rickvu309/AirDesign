import { colorVariable, numberVariable, type PlacementRules } from "@airdesign/doom"

import { variablesOf } from "./variables.js"

export const placementRules: PlacementRules = {
  variables: variablesOf,
  defaults: (theme, size) => {
    const variables = variablesOf(theme, size)
    const number = (name: string) => numberVariable(variables, name)
    const ink = (name: string) => ({ kind: "solid" as const, color: colorVariable(variables, name) })
    return {
      gap: number("gap.group"),
      cellGap: number("space.350"),
      margin: number("layout.margin.side"),
      cardRadius: number("radius.card"),
      iconSide: number("sizing.icon"),
      lineWeight: number("stroke.regular"),
      strokeWeight: number("stroke.thin"),
      shadowOpacity: number("opacity.300"),
      headerRule: { weight: number("stroke.thin"), ink: ink("color.text.default") },
      rowRule: { weight: number("stroke.hairline"), ink: ink("color.rule") },
    }
  },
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
