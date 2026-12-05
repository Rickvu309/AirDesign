import type { Text, TextStyleName } from "@airdesign/doom"
import { BlockPropertyError, choice, emphasis, emphases, filled, text } from "../block-props.js"
import type { TemplateNode } from "../block-tree.js"
import { definePart } from "./define-part.js"
import { textLayer } from "./text-layer.js"

function fieldLine(name: string, chars: string, style: TextStyleName, ...spans: Text["spans"]): TemplateNode {
  return {
    type: "shape",
    name,
    props: {
      geometry: { kind: "rect" },
      sizing: { w: "fill", h: "hug" },
      text: {
        chars,
        spans,
        paras: [{ wrap: "pretty" }],
        style,
        resize: "height",
        alignV: "top",
        wrap: "words",
      },
    },
  }
}

export const keyValue = definePart({
  name: "key-value",
  group: "text",
  tier: "simple",
  props: {
    name: text("Pair"),
    key: filled("Founded"),
    value: text("2019"),
    treatment: choice(["field", "inline", "identifier", "contact-value"], "field"),
    emphasis,
  },
  variants: emphases,
  settings: {
    style: "body",
    identifier: "caption",
    keys: { default: "text2", emphasised: "text2", muted: "text2" },
    values: { default: "text", emphasised: "accent1", muted: "text2" },
  },
  build: ({ name, key, value, emphasis, treatment }, { style, identifier, keys, values }) => {
    if (treatment === "contact-value") return textLayer({ name, text: value, emphasis }, { style: identifier })
    if (treatment === "identifier")
      return textLayer({ name, text: value ? `${key}  **${value}**` : key, emphasis }, { style: identifier })
    if (!filled("").accepts(value))
      throw new BlockPropertyError("value", "key-value: give the field a value on one line")
    const label = key.trim()
    const content = value.trim()
    const keyRun = { color: { var: keys[emphasis] } }
    const valueRun = { color: { var: values[emphasis] }, ...(emphasis === "muted" ? {} : { bold: true }) }
    if (treatment === "inline") {
      const named = `${label}:`
      const chars = `${named} ${content}`
      return fieldLine(name, chars, style, { end: named.length, ...keyRun }, { end: chars.length, ...valueRun })
    }
    return {
      type: "frame",
      name: `${name} pair`,
      props: {
        sizing: { w: "fill", h: "hug" },
        layout: { mode: "column", gap: 0, padding: { t: 0, r: 0, b: 0, l: 0 }, align: "top-left" },
      },
      children: [
        fieldLine(`Key: ${name}`, label, identifier, { end: label.length, ...keyRun }),
        fieldLine(name, content, style, { end: content.length, ...valueRun }),
      ],
    }
  },
})
