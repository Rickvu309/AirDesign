import { type DeckValues, numberVariable, type Props, type Theme } from "@airdesign/doom"

import { variablesOf } from "../variables/index.js"
import type { Stops } from "./block-fill.js"

type Deck = { readonly theme: Theme; readonly size: Props["size"]; readonly values?: DeckValues | undefined }

export function fillStops({ theme, size, values }: Deck, keepType: boolean): Stops {
  const variables = variablesOf(theme, size, values)
  const scale = [...new Set(Object.values(theme.textStyles).map(({ size: own }) => own))].sort((a, b) => a - b)
  return {
    most: numberVariable(variables, "layout.fill.most"),
    zoom: numberVariable(variables, "layout.fill.zoom"),
    sizeOf: (style) => theme.textStyles[style].size,
    keepType,
    stepOf: (from, k) => Math.max(from, ...scale.filter((each) => each >= from && each <= from * k)),
  }
}
