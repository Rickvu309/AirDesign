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
    size: choice(
      ["regular", "small", "caption", "minor", "body2", "heading", "subheading", "heading-compact", "secondary"],
      "regular",
    ),
    align: choice(aligns, "left"),
    side: choice(["none", ...sides], "none"),
    fit: choice(["wrap", "hug"], "wrap"),
    on: choice(["page", "accent"], "page"),
    lines: level(0, 16),
    treatment: choice(["plain", "table heading", "table stub"], "plain"),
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
      heading: { style: "heading" },
      subheading: { style: "body2", bold: true },
      "heading-compact": { style: "body", bold: true },
      secondary: { style: "body2" },
    },
    table: {
      "table heading": { style: "label", color: { var: "text2" }, alignV: "bottom", fill: true },
      "table stub": { style: "body2", fill: true },
    },
    missing: "—",
    gap: "{part.label.gap}",
    onAccent: { var: "background" },
  },
  build: (
    { size, side, fit, on, lines, treatment, table, weight, figures, ...words },
    { looks, table: treatments, missing, gap, onAccent },
  ) => {
    if (treatment !== "plain")
      return textLayer(
        { ...words, text: treatment === "table stub" && words.text.trim() === "" ? missing : words.text },
        { ...treatments[treatment], ...(weight === "bold" ? { bold: true } : {}) },
      )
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
