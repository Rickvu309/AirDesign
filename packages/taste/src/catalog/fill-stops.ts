import { numberVariable } from "@airdesign/doom"

import type { Stops } from "./block-fill.js"
import type { Placed } from "./block-room.js"
import { type Drawing, variablesIn } from "./page-scale.js"

export function fillStops(deck: Placed & Drawing, keepType: boolean): Stops {
  return {
    most: numberVariable(variablesIn(deck), "layout.fill.most"),
    keepType,
  }
}
