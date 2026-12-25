import { findPalettes } from "@airdesign/catalog/design-search"

import { defineOperation } from "../operation.js"
import { materialAsk } from "../material-ask.js"

export const palettes = defineOperation({
  name: "palettes",
  readsNoDeck: true,
  guide: "look",
  fields: ["query", "count"],
  example: 'palettes({ query: "calm spa" })',
  run: (at, input) => {
    const ask = materialAsk(input, 'Give the mood, subject or colour, such as "calm spa" or "dark tech".')
    return "refused" in ask ? at.refuse(ask.refused) : findPalettes(ask.query, ask.count)
  },
})
