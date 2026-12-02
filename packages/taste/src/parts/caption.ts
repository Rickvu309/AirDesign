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
    ink: choice(["quiet", "inherit"], "quiet"),
    size: choice(["regular", "compact", "label"], "regular"),
  },
  variants: emphases,
  settings: { styles: { regular: "body2", compact: "caption" }, color: { var: "text2" } },
  build: ({ size, ink, ...words }, { styles, color }, _content, kit) =>
    size === "label"
      ? kit.part("label", {
          ...words,
          size: "small",
          emphasis: ink === "quiet" && words.emphasis === "default" ? "muted" : words.emphasis,
        })
      : textLayer(words, { style: styles[size], ...(ink === "quiet" ? { color } : {}) }),
})
