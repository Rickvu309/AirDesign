import { choice, emphasis, emphases, level, text } from "../block-props.js"
import { beside, sides } from "./beside.js"
import { cellRoles, cellText, cellWeights } from "./cell.js"
import { definePart } from "./define-part.js"
import { aligns, textBeside, textLayer } from "./text-layer.js"

export const label = definePart({
  name: "label",
  group: "text",
  tier: "simple",
  props: {
    name: text("Label"),
    text: text(""),
    emphasis,
    size: choice(["regular", "small", "caption", "minor", "body2"], "regular"),
    align: choice(aligns, "left"),
    side: choice(["none", ...sides], "none"),
    fit: choice(["wrap", "hug"], "wrap"),
    on: choice(["page", "accent"], "page"),
    lines: level(0, 16),
    table: choice(["none", ...cellRoles], "none"),
    weight: choice(cellWeights, "regular"),
    figures: choice(["default", "tabular"], "default"),
  },
  variants: emphases,
  settings: {
    looks: {
      regular: { style: "body" },
      small: { style: "label" },
      caption: { style: "caption" },
      body2: { style: "body2" },
      minor: { style: "body2", size: "{part.label.minor}" },
    },
    gap: "{part.label.gap}",
    onAccent: { var: "background" },
  },
  build: ({ size, side, fit, on, lines, table, weight, figures, ...words }, { looks, gap, onAccent }) => {
    if (table !== "none")
      return cellText({ ...words, role: table, align: words.align === "right" ? "end" : "start", weight })
    const look = {
      ...looks[size],
      ...(on === "accent" ? { color: onAccent } : {}),
      ...(figures === "tabular" ? { figures } : {}),
      ...(weight === "bold" ? { bold: true } : {}),
    }
    return side === "none"
      ? textLayer(words, { ...look, hug: fit === "hug", ...(lines === 0 ? {} : { lines }) })
      : textBeside(words, look, { ...beside(side, gap), hug: fit === "hug" })
  },
})
