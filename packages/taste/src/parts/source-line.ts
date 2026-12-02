import { emphasis, filled, text } from "../block-props.js"
import { definePart } from "./define-part.js"
import { textLayer } from "./text-layer.js"

export const sourceLine = definePart({
  name: "source-line",
  group: "wayfinding",
  tier: "simple",
  props: {
    name: text("Source"),
    text: filled("National accounts, 2026"),
    attribution: text(""),
    boundaryCredit: text("", "geographic boundary credits shown below the data source"),
    emphasis,
  },
  variants: [],
  settings: { style: "caption", size: "{part.source-line.size}", color: { var: "text2" } },
  build: ({ name, text, emphasis, attribution, boundaryCredit }, look) => {
    const source = text.trim().replace(/\s*\r?\n\s*/gu, " ")
    if (boundaryCredit !== "") return textLayer({ name, text: `Source: ${source}\n${boundaryCredit}`, emphasis }, look)
    if (attribution === "") return textLayer({ name, text: `Source: ${source}`, emphasis }, look)
    return textLayer(
      { name, text: `Source: ${source}.\n${attribution}`, emphasis },
      { style: look.style, color: look.color },
    )
  },
})
