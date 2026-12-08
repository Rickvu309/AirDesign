import { choice, emphasis, emphases, text } from "../../block-props.js"
import { definePart } from "../define-part.js"
import { aligns, textLayer } from "../text-layer.js"

export const bigNumber = definePart({
  name: "big-number",
  group: "text",
  tier: "simple",
  props: {
    name: text("Number"),
    text: text(""),
    emphasis,
    size: choice(["regular", "medium", "small", "donut-centre"], "regular"),
    align: choice(aligns, "left"),
    figures: choice(["tabular", "default"], "tabular"),
  },
  variants: emphases,
  settings: {
    looks: {
      regular: { style: "bigNumber" },
      medium: { style: "bigNumber", size: "{part.big-number.medium}" },
      small: { style: "heading" },
      "donut-centre": { style: "caption" },
    },
    figures: "tabular",
  },
  build: ({ size, figures: spacing, ...words }, { looks, figures }) =>
    textLayer(words, { ...looks[size], ...(size !== "donut-centre" && spacing === "tabular" ? { figures } : {}) }),
})
