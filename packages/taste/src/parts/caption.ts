import { choice, emphasis, emphases, text } from "../block-props.js"
import { definePart } from "./define-part.js"
import { aligns, byline, textLayer } from "./text-layer.js"

export const caption = definePart({
  name: "caption",
  group: "text",
  tier: "simple",
  props: {
    name: text("Caption"),
    text: text(""),
    emphasis,
    align: choice(aligns, "left"),
    lastWords: choice(["apart", "together"], "apart"),
    ink: choice(["quiet", "inherit"], "quiet"),
    weight: choice(["regular", "bold"], "regular"),
    size: choice(["regular", "compact", "body", "label", "picture-label", "heading", "headline", "byline"], "regular"),
    detail: text(""),
  },
  variants: emphases,
  settings: {
    styles: {
      regular: "body2",
      compact: "caption",
      body: "body",
      label: "label",
      "picture-label": "label",
      heading: "heading",
      headline: "heading",
    },
    color: { var: "text2" },
  },
  build: ({ size, ink, weight, lastWords, detail, ...words }, { styles, color }) =>
    size === "byline"
      ? byline(words, detail)
      : textLayer(words, {
          style: styles[size],
          ...(size === "heading" ? { fontRole: "body" } : {}),
          bold: weight === "bold",
          lastWordsTogether: lastWords === "together",
          ...(ink === "quiet" ? { color } : {}),
        }),
})
