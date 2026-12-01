import { emphasis, emphases, filled, text } from "../block-props.js"
import { definePart } from "./define-part.js"

export const codeMark = definePart({
  name: "code-mark",
  group: "text",
  tier: "simple",
  props: {
    name: text("Code mark"),
    before: text(""),
    code: filled("TypeScript"),
    after: text(""),
    emphasis,
  },
  variants: emphases,
  settings: {
    font: "{font.mono}",
    size: "{part.code-mark.size}",
    inks: { default: "text", emphasised: "text", muted: "text2" },
  },
  build: ({ name, before, code, after, emphasis }, { font, size, inks }) => {
    const codeEnd = before.length + code.length
    const chars = before + code + after
    const color = { var: inks[emphasis] }
    const alone = before === "" && after === ""
    return {
      type: "shape",
      name,
      props: {
        geometry: { kind: "rect" },
        sizing: { w: alone ? "hug" : "fill", h: "hug" },
        text: {
          chars,
          spans: [
            ...(before === "" ? [] : [{ end: before.length, size, color }]),
            { end: codeEnd, font, size, color, ...(emphasis === "emphasised" ? { bold: true } : {}) },
            ...(after === "" ? [] : [{ end: chars.length, size, color }]),
          ],
          paras: [{}],
          style: "body2",
          resize: alone ? "widthAndHeight" : "height",
          alignV: "top",
          wrap: alone ? "none" : "words",
        },
      },
    }
  },
})
