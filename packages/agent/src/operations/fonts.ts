import { findFonts } from "@airdesign/catalog/design-search"

import { defineOperation } from "../operation.js"
import { materialAsk } from "../material-ask.js"

export const fonts = defineOperation({
  name: "fonts",
  readsNoDeck: true,
  guide: "look",
  fields: ["query", "count"],
  example: 'fonts({ query: "elegant serif vietnamese" })',
  run: (at, input) => {
    const ask = materialAsk(input, 'Give the feel, kind or language, such as "elegant serif vietnamese".')
    return "refused" in ask ? at.refuse(ask.refused) : findFonts(ask.query, ask.count)
  },
})
