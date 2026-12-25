import { findLooks } from "@airdesign/catalog/design-search"

import { defineOperation } from "../operation.js"
import { materialAsk } from "../material-ask.js"

const usuallyShown = 3

const commit =
  "A brand, template or look the person gave comes first. Otherwise take the look only this sender could own and commit to it: build what `first` says, at that size, not a safer version, and set its fonts and its palette or one near it. Set prices, dates and phone numbers in the body font when the heading font's digits dip below the line. Then run its material's `script` as it stands and look at the sheets. Place what serves the idea large, under or beside your own drawing. A picture that does not fit is worse than none."

const unsuited =
  "Nothing suits these words. Ask again with two to four plain English words for the subject, or design your own direction: these are only starting points."

export const looks = defineOperation({
  name: "looks",
  readsNoDeck: true,
  guide: "look",
  fields: ["query", "count"],
  example: 'looks({ query: "vietnamese tea premium" })',
  run: (at, input) => {
    const ask = materialAsk(input, 'Give the subject and mood, such as "vietnamese tea premium".', usuallyShown)
    if ("refused" in ask) return at.refuse(ask.refused)
    const found = findLooks(ask.query, ask.count)
    return { looks: found, next: found.some(({ suits }) => suits) ? commit : unsuited }
  },
})
