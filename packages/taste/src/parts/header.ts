import { choice, emphasis, emphases, level, text } from "../block-props.js"
import { definePart } from "./define-part.js"
import { aligns, textLayer } from "./text-layer.js"

export const header = definePart({
  name: "header",
  group: "text",
  tier: "simple",
  props: {
    name: text("Header"),
    text: text(""),
    emphasis,
    size: choice(["minor", "smaller", "small", "regular", "large"], "regular"),
    lastWords: choice(["apart", "together"], "apart"),
    lines: level(0, 16),
    align: choice(aligns, "left"),
    treatment: choice(["standalone", "title-strip"], "standalone"),
    on: choice(["page", "accent", "muted"], "page"),
  },
  variants: emphases,
  settings: {
    strip: { minor: "body2", smaller: "caption", small: "body", regular: "heading", large: "display" },
    colors: { page: "text", accent: "background", muted: "text2" },
    sizes: {
      minor: { style: "body2", bold: true, size: "{part.header.minor}" },
      smaller: { style: "body2", bold: true },
      small: { style: "body", bold: true },
      regular: { style: "heading" },
      large: { style: "display" },
    },
  },
  build: ({ size, lastWords, lines, treatment, on, ...words }, { sizes, strip, colors }) =>
    textLayer(
      words,
      treatment === "title-strip"
        ? { style: strip[size], color: { var: colors[on] }, alignV: "center", bold: true }
        : {
            ...sizes[size],
            lastWordsTogether: lastWords === "together",
            ...(lines === 0 ? {} : { lines }),
          },
    ),
})
