import { emphasis, emphases, filled, text } from "../block-props.js"
import { definePart } from "./define-part.js"

export const keyValue = definePart({
  name: "key-value",
  group: "text",
  tier: "simple",
  props: { name: text("Pair"), key: filled("Founded"), value: filled("2019"), emphasis },
  variants: emphases,
  settings: {
    style: "body",
    keys: { default: "text2", emphasised: "text2", muted: "text2" },
    values: { default: "text", emphasised: "accent1", muted: "text2" },
  },
  build: ({ name, key, value, emphasis }, { style, keys, values }) => {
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
