import { BlockPropertyError, choice, emphasis, emphases, filled, text } from "../block-props.js"
import { definePart } from "./define-part.js"
import { textLayer } from "./text-layer.js"

export const keyValue = definePart({
  name: "key-value",
  group: "text",
  tier: "simple",
  props: {
    name: text("Pair"),
    key: filled("Founded"),
    value: text("2019"),
    treatment: choice(["field", "identifier", "contact-value"], "field"),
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
    const named = `${key.trim()}:`
    const chars = `${named} ${value.trim()}`
    return {
      type: "shape",
      name,
      props: {
        geometry: { kind: "rect" },
        sizing: { w: "fill", h: "hug" },
        text: {
          chars,
          spans: [
            { end: named.length, color: { var: keys[emphasis] } },
            { end: chars.length, color: { var: values[emphasis] }, ...(emphasis === "muted" ? {} : { bold: true }) },
          ],
          paras: [{ wrap: "pretty" }],
          style,
          resize: "height",
          alignV: "top",
          wrap: "words",
        },
      },
    }
  },
})
