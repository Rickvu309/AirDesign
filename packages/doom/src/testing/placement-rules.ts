import type { VariablesOf } from "../model/index.js"
import type { Defaults, PlacementRules } from "../intents/index.js"
import { slideColors } from "./picture-card-art.js"

export const defaults: Defaults = {
  gap: 24,
  margin: 120,
  body: { y: 280, h: 680 },
  margins: { y: 80, h: 920 },
  cardRadius: 16,
  cardInset: 24,
  cardFill: slideColors.white,
  iconSide: 96,
  lineWeight: 3,
  strokeWeight: 2,
  shadowOpacity: 0.3,
}

export const restyledFont = "Lora"

export const variables: VariablesOf = (theme, size) => {
  const restyled = theme.fonts.heading === restyledFont
  return {
    "radius.card": restyled ? 4 : 16,
    "gap.group": restyled ? 32 : 24,
    "stroke.thin": restyled ? 3 : 2,
    "opacity.200": restyled ? 0.3 : 0.2,
    "part.card.rule": restyled ? "background2+12" : "text+85",
    "part.card.fade": restyled ? 0.8 : 0.5,
    "part.arrow.gap": restyled ? 12 : 8,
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
}
