import { choice, emphasis, emphases, level, text } from "../block-props.js"
import type { TemplateNode } from "../block-tree.js"
import { beside, sides } from "./beside.js"
import { cellRoles, cellText, cellWeights } from "./cell.js"
import { definePart } from "./define-part.js"
import { aligns, textBeside, textLayer } from "./text-layer.js"

export function byline(name: string, person: string, role: string): TemplateNode {
  const lines = [person.trim(), role.trim()].filter((line) => line !== "")
  const chars = lines.join("\n")
  const first = lines[0] ?? ""
  return {
    type: "shape",
    name,
    props: {
      geometry: { kind: "rect" },
      sizing: { w: "fill", h: "hug" },
      text: {
        chars,
        spans:
          person.trim() === ""
            ? [{ end: chars.length, color: { var: "text2" } }]
            : [
                { end: first.length, bold: true, color: { var: "text" } },
                ...(lines.length > 1 ? [{ end: chars.length, color: { var: "text2" } } as const] : []),
              ],
        paras: lines.map(() => ({})),
        style: "body2",
        resize: "height",
        alignV: "top",
        wrap: "words",
      },
    },
  }
}

export const label = definePart({
  name: "label",
  group: "text",
  tier: "simple",
  props: {
    name: text("Label"),
    text: text(""),
    detail: text(""),
    emphasis,
    size: choice(
      [
        "regular",
        "small",
        "caption",
        "minor",
        "body2",
        "heading",
        "subheading",
        "heading-compact",
        "secondary",
        "byline",
      ],
      "regular",
    ),
    align: choice(aligns, "left"),
    side: choice(["none", ...sides], "none"),
    fit: choice(["wrap", "hug"], "wrap"),
    on: choice(["page", "accent"], "page"),
    backdrop: choice(["none", "page"], "none"),
    lines: level(0, 16),
    lastWords: choice(["apart", "together"], "apart"),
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
    backdrop: "{part.label.backdrop}",
  },
  build: (
    { size, side, fit, on, backdrop, lines, lastWords, treatment, table, weight, figures, detail, ...words },
    { looks, table: treatments, missing, gap, onAccent, backdrop: page },
  ) => {
    if (size === "byline") return byline(words.name, words.text, detail)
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
    const layer =
      side === "none"
        ? textLayer(words, {
            ...look,
            hug: fit === "hug",
            lastWordsTogether: lastWords === "together",
            ...(lines === 0 ? {} : { lines }),
          })
        : textBeside(words, look, { ...beside(side, gap), hug: fit === "hug" })
    return backdrop === "page"
      ? { ...layer, props: { ...layer.props, fills: [{ kind: "solid", color: page }] } }
      : layer
  },
})
