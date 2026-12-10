import { type DeckValues, numberVariable, type Props, type Theme } from "@airdesign/doom"

import { variablesOf } from "../variables/index.js"
import type { Stops } from "./block-fill.js"

type Deck = { readonly theme: Theme; readonly size: Props["size"]; readonly values?: DeckValues | undefined }

export function fillStops({ theme, size, values }: Deck, keepType: boolean): Stops {
  const variables = variablesOf(theme, size, values)
  return {
    most: numberVariable(variables, "layout.fill.most"),
    keepType,
  }
}
