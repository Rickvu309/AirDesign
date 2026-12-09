import { choice, emphasis, emphases, level, text } from "../../tree/index.js"
import { definePart } from "../define-part.js"
import { aligns, textLayer } from "../text-layer.js"

export const header = definePart({
  name: "header",
  group: "text",
  tier: "simple",
  props: {
    name: text("Header"),
    text: text(""),
    emphasis,
    size: choice(["eyebrow", "minor", "smaller", "small", "regular", "large", "feature"], "regular"),
    lastWords: choice(["apart", "together"], "apart"),
    lines: level(0, 16),
    align: choice(aligns, "left"),
  },
  variants: emphases,
  settings: {
    sizes: {
      eyebrow: { style: "label", color: { var: "accent1" } },
      minor: { style: "body2", bold: true, size: "{part.header.minor}" },
      smaller: { style: "body2", bold: true },
      small: { style: "body", bold: true },
      regular: { style: "heading" },
      large: { style: "display" },
      feature: { style: "display", bold: true },
    },
  },
  build: ({ size, lastWords, lines, ...words }, { sizes }) =>
    textLayer(words, {
      ...sizes[size],
      lastWordsTogether: lastWords === "together",
      ...(lines === 0 ? {} : { lines }),
    }),
})
