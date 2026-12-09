import * as doom from "@airdesign/doom"
import { variablesOf } from "@airdesign/taste"

import { brandAccents, brandEntries } from "../brand-accents.js"
import { themeValues } from "../deck-read.js"
import { exampleAccent } from "../example-art.js"
import { defineOperation } from "../operation.js"
import { styleChoice } from "../style-choice.js"

export const variables = defineOperation({
  name: "variables",
  fields: ["style", "variant", "colors", "fonts", "name", "nameFollows", "language", "size"],
  writes: true,
  example: `variables({ colors: { accent1: "${exampleAccent}" } })["layout.margin.side"]`,
  run: async (at, { style: requested, variant, colors, ...look }) => {
    const chosen = styleChoice(requested, variant)
    if ("refusal" in chosen) return at.refuse(chosen.refusal)
    const { plain, brands } = brandEntries(colors)
    const onlyBrands = brands.length > 0 && Object.keys(plain as object).length === 0
    const asked = { ...look, ...(colors === undefined || onlyBrands ? {} : { colors: plain }) }
    if (Object.keys(asked).length > 0 || chosen.theme !== undefined)
      await at.edit({ ...asked, ...(chosen.theme === undefined ? {} : { theme: chosen.theme }), op: "variables" })
    if (brands.length > 0) {
      const find = (name: string, field: string) => at.images([name], field)
      const made = await brandAccents(brands, doom.deckOf(at.view).theme, find)
      if (!made.ok) return at.refuse(made.refusal)
      await at.edit({ colors: made.accents, op: "variables" })
    }
    const { theme, size, values } = doom.deckOf(at.view)
    const named = Object.entries(variablesOf(theme, size, values)).filter(([name]) => !(name in doom.oldVariableNames))
    const said = "note" in chosen && chosen.note !== undefined ? { note: chosen.note } : {}
    return { ...said, ...themeValues(theme), ...Object.fromEntries(named) }
  },
})
