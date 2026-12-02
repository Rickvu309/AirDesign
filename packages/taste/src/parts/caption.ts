import { choice, emphasis, emphases, text } from "../block-props.js"
import { definePart } from "./define-part.js"
import { aligns, textLayer } from "./text-layer.js"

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
    size: choice(["regular", "compact", "body", "label", "picture-label"], "regular"),
  },
  variants: emphases,
  settings: {
    styles: { regular: "body2", compact: "caption", body: "body", "picture-label": "label" },
    color: { var: "text2" },
  },
  build: ({ size, ink, weight, lastWords, ...words }, { styles, color }, _content, kit) =>
    size === "label"
      ? kit.part("label", {
          ...words,
          size: "small",
          weight,
          lastWords,
          emphasis: ink === "quiet" && words.emphasis === "default" ? "muted" : words.emphasis,
        })
      : textLayer(words, {
          style: styles[size],
          bold: weight === "bold",
          lastWordsTogether: lastWords === "together",
          ...(ink === "quiet" ? { color } : {}),
        }),
})
