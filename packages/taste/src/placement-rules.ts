import { colorVariable, type Defaults, numberVariable, type PlacementRules, type Product } from "@airdesign/doom"

import core from "../files/variables/core.json" with { type: "json" }
import { olderDrawing } from "./older-drawing.js"
import { restyledBlocks } from "./restyled-blocks.js"
import { variablesOf } from "./variables/index.js"

const edgeShare = core["layout.placement.edgeShare"]

const edgeMargins = (h: number): Defaults["margins"] => {
  const edge = Math.round(h * edgeShare)
  return { y: edge, h: h - 2 * edge }
}

const marginsOf = {
  deck: edgeMargins,
  page: (_, body) => body,
  motion: edgeMargins,
} satisfies Record<Product, (h: number, body: Defaults["body"]) => Defaults["margins"]>

export const placementRules: PlacementRules = {
  variables: variablesOf,
  restyle: restyledBlocks,
  olderDrawing,
  defaults: (theme, size, values) => {
    const variables = variablesOf(theme, size, values)
    const number = (name: string) => numberVariable(variables, name)
    const body = { y: number("layout.region.body.y"), h: number("layout.region.body.h") }
    return {
      gap: number("gap.group"),
      margin: number("layout.margin.side"),
      body,
      margins: marginsOf[size.product](size.h, body),
      cardRadius: number("radius.card"),
      cardInset: number("inset.card"),
      cardFill: colorVariable(variables, "color.logo.card"),
      iconSide: number("sizing.icon.large"),
      lineWeight: number("stroke.regular"),
      strokeWeight: number("stroke.thin"),
      shadowOpacity: number("opacity.300"),
    }
  },
  smallestFreeShare: {
    w: core["layout.placement.smallestFreeWidthShare"],
    h: core["layout.placement.smallestFreeHeightShare"],
  },
  edgeShare,
  freeMarginShare: core["layout.placement.freeMarginShare"],
  strokeReachShare: core["layout.placement.strokeReachShare"],
  iconStrokeDivisor: core["layout.placement.iconStrokeDivisor"],
}
