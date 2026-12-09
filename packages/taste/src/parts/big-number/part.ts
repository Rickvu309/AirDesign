import { choice, emphasis, emphases, text } from "../../tree/index.js"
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
    on: choice(["page", "accent"], "page"),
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
    onAccent: { var: "background" },
  },
  build: ({ size, figures: spacing, on, ...words }, { looks, figures, onAccent }) =>
    textLayer(words, {
      ...looks[size],
      ...(size !== "donut-centre" && spacing === "tabular" ? { figures } : {}),
      ...(on === "accent" ? { color: onAccent } : {}),
    }),
})
