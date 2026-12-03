import { numberVariable, type PlacementRules } from "@airdesign/doom"

import { restyledBlocks } from "./restyled-blocks.js"
import { variablesOf } from "./variables.js"

export const placementRules: PlacementRules = {
  variables: variablesOf,
  restyle: restyledBlocks,
  defaults: (theme, size) => {
    const variables = variablesOf(theme, size)
    const number = (name: string) => numberVariable(variables, name)
    return {
      gap: number("gap.group"),
      margin: number("layout.margin.side"),
      body: { y: number("layout.region.body.y"), h: number("layout.region.body.h") },
      cardRadius: number("radius.card"),
      iconSide: number("sizing.icon.large"),
      lineWeight: number("stroke.regular"),
      strokeWeight: number("stroke.thin"),
      shadowOpacity: number("opacity.300"),
    }
  },
  smallestFreeShare: { w: 0.1, h: 0.05 },
  edgeShare: 1 / 13.5,
  freeMarginShare: 0.04,
  strokeReachShare: 0.02,
  iconStrokeDivisor: 12,
}
