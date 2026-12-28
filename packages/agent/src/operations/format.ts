import * as doom from "@airdesign/doom"

import { formatNames, formats, inFormat } from "../film-formats.js"
import { listed, wrongIn } from "../film-photos.js"
import { defineOperation } from "../operation.js"

export const format = defineOperation({
  name: "format",
  fields: ["to"],
  product: "motion",
  guide: "film-formats",
  example: 'format({ to: "9:16" })',
  run: (at, { to }) => {
    const shape = formatNames.includes(to as never) ? formats[to as keyof typeof formats] : undefined
    if (shape === undefined) return wrongIn(at)("to", `Give ${listed(formatNames)}.`)
    const { w, h } = doom.shapeSizes[shape]
    const [was, wrong] = [doom.shapeOf(doom.deckOf(at.view).size), wrongIn(at)]
    if (shape === was) return wrong("to", `The film is ${String(to)} already. Leave format out to work on it.`)
    const why = at.enter(shape)
    if (why !== undefined) return wrong("to", why)
    return { size: { w, h }, works: inFormat }
  },
})
