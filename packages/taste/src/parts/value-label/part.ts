import { choice, emphasis, emphases, text } from "../../block-props.js"
import { beside, sides } from "../beside.js"
import { cellRoles, cellText, cellWeights } from "../cell/part.js"
import { definePart } from "../define-part.js"
import { aligns, textBeside, textLayer } from "../text-layer.js"

export function nodeDetailText(words: Parameters<typeof textLayer>[0], inset: `{${string}}`) {
  return textLayer(words, { style: "caption", alignV: "center", inset })
}

export const valueLabel = definePart({
  name: "value-label",
  group: "text",
  tier: "simple",
  props: {
    name: text("Value"),
    text: text(""),
    emphasis,
    side: choice(["none", ...sides], "right"),
    on: choice(["page", "accent"], "page"),
    size: choice(["regular", "large", "headline"], "regular"),
    ink: choice(["text", "accent"], "text"),
    fit: choice(["hug", "wrap"], "hug"),
    from: choice(["edge", "centre", "bubble", "series"], "edge"),
    align: choice(aligns, "left"),
    treatment: choice(
      ["value", "node-detail", "compact-node-detail", "table", "heat", "dial", "compact dial", "share"],
      "value",
    ),
    table: choice(["none", ...cellRoles], "none"),
    weight: choice(cellWeights, "regular"),
    figures: choice(["default", "tabular"], "default"),
  },
  variants: emphases,
  settings: {
    nodeInsets: {
      "node-detail": "{part.value-label.nodeInset}",
      "compact-node-detail": "{part.value-label.compactNodeInset}",
    },
    styles: { regular: "caption", large: "body", headline: "heading" },
    gaps: {
      edge: "{part.value-label.gap}",
      series: "{part.value-label.gap.series}",
      centre: "{part.value-label.gap.centre}",
      bubble: "{part.value-label.gap.bubble}",
    },
    looks: {
      table: { style: "body2", fill: true },
      heat: { style: "caption", alignV: "center", fill: true },
      dial: { style: "bigNumber", figures: "tabular" },
      "compact dial": { style: "heading", figures: "tabular" },
      share: { style: "body" },
    },
    missing: "—",
    onAccent: { var: "background" },
  },
  build: (
    { name, text, emphasis, side, on, size, from, align, table, weight, treatment, ink, fit, figures },
    { styles, gaps, onAccent, nodeInsets, looks, missing },
  ) => {
    if (table !== "none")
      return cellText({ name, text, emphasis, role: table, align: align === "right" ? "end" : "start", weight })
    if (treatment === "node-detail" || treatment === "compact-node-detail")
      return nodeDetailText({ name, text, align, emphasis }, nodeInsets[treatment])
    if (treatment !== "value") {
      const written = treatment === "table" && text.trim() === "" ? missing : text
      const label = textLayer(
        { name, text: written, emphasis, align },
        {
          ...looks[treatment],
          ...(treatment === "heat" && size === "large" ? { style: styles.large } : {}),
          ...(weight === "bold" ? { bold: true } : {}),
          ...(figures === "tabular" ? { figures } : {}),
          ...(on === "accent" ? { color: onAccent } : {}),
        },
      )
      const said = label.props?.text
      return treatment === "heat" && typeof said === "object"
        ? { ...label, props: { ...label.props, text: { ...said, resize: "fixed" } } }
        : label
    }
    const words = {
      name,
      text,
      align,
      emphasis: size === "headline" || emphasis === "muted" || ink === "accent" ? emphasis : "default",
    } as const
    const look = {
      style: styles[size],
      bold: size !== "headline" && emphasis === "emphasised",
      ...(size === "headline" || figures === "tabular" ? { figures: "tabular" as const } : {}),
      ...(on === "accent" ? { color: onAccent } : {}),
    }
    return side === "none"
      ? textLayer(words, look)
      : textBeside(words, look, { ...beside(side, gaps[from]), hug: fit === "hug" })
  },
})
