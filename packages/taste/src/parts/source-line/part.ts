import { choice, emphasis, text } from "../../tree/index.js"
import { definePart } from "../define-part.js"
import { textLayer } from "../text-layer.js"

const source = text("National accounts, 2026", "nonempty attribution text")

export const sourceLine = definePart({
  name: "source-line",
  group: "wayfinding",
  tier: "simple",
  props: {
    name: text("Source"),
    text: {
      ...source,
      accepts: (value): value is string => source.accepts(value) && value.trim() !== "",
    },
    attribution: text(""),
    boundaryCredit: text("", "geographic boundary credits shown below the data source"),
    breaks: choice(["join", "preserve"], "join"),
    textSize: choice(["source", "caption"], "source"),
    emphasis,
  },
  variants: [],
  settings: { style: "caption", sourceSize: "{part.source-line.size}", color: { var: "text2" } },
  build: ({ name, text, emphasis, breaks, textSize, attribution, boundaryCredit }, { sourceSize, ...look }) => {
    const credit = breaks === "preserve" ? text.trim() : text.trim().replace(/(?:(?<!\s)\s+)?\r?\n\s*/gu, " ")
    const lines = boundaryCredit === "" ? credit : `${credit}\n${boundaryCredit}`
    const attributed = boundaryCredit === "" && attribution !== ""
    return textLayer(
      { name, text: `Source: ${attributed ? `${lines}.\n${attribution}` : lines}`, emphasis },
      { ...look, ...(textSize === "source" && !attributed ? { size: sourceSize } : {}) },
    )
  },
})
