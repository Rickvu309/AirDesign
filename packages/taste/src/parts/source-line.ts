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
    emphasis,
  },
  variants: [],
  settings: { style: "caption", size: "{part.source-line.size}", color: { var: "text2" } },
  build: ({ name, text, emphasis }, look) =>
    textLayer({ name, text: `Source: ${text.trim().replace(/\s*\r?\n\s*/gu, " ")}`, emphasis }, look),
})
