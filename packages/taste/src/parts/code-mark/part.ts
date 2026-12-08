import { choice, emphasis, emphases, filled, text } from "../../block-props.js"
import { definePart } from "../define-part.js"

export const codeMark = definePart({
  name: "code-mark",
  group: "text",
  tier: "simple",
  props: {
    name: text("Code mark"),
    before: text(""),
    code: filled("TypeScript"),
    after: text(""),
    treatment: choice(["inline", "line", "gutter"], "inline"),
    line: text(""),
    density: choice(["regular", "compact"], "regular"),
    on: choice(["page", "highlight"], "page"),
    emphasis,
  },
  variants: emphases,
  settings: {
    font: "{font.mono}",
    size: "{part.code-mark.size}",
    lineSize: "{part.code-mark.lineSize}",
    inks: { default: "text", emphasised: "text", muted: "text2" },
    onHighlight: "background",
    styles: { regular: "body2", compact: "caption" },
  },
  build: (
    { name, before, code, after, emphasis, treatment, line, density, on },
    { font, size, lineSize, inks, onHighlight, styles },
  ) => {
    const color = { var: on === "highlight" ? onHighlight : inks[emphasis] }
    const bold = emphasis === "emphasised"
    if (treatment !== "inline") {
      const gutter = treatment === "gutter"
      return {
        type: "shape",
        name,
        props: {
          sizing: gutter ? { w: "fixed", h: "fixed" } : { w: "hug", h: "hug" },
          geometry: { kind: "rect" },
          text: {
            chars: line,
            spans: line === "" ? [] : [{ end: line.length, font, size: lineSize, color, ...(bold ? { bold } : {}) }],
            paras: [{ align: gutter ? "right" : "left" }],
            style: styles[density],
            resize: gutter ? "fixed" : "widthAndHeight",
            alignV: "center",
            wrap: "none",
          },
        },
      }
    }
    const codeEnd = before.length + code.length
    const chars = before + code + after
    const alone = before === "" && after === ""
    const ink = { color, ...(alone || !bold ? { size } : {}), ...(bold ? { bold } : {}) }
    return {
      type: "shape",
      name,
      props: {
        geometry: { kind: "rect" },
        sizing: { w: alone ? "hug" : "fill", h: "hug" },
        text: {
          chars,
          spans: [
            ...(before === "" ? [] : [{ end: before.length, ...ink }]),
            { end: codeEnd, font, ...ink },
            ...(after === "" ? [] : [{ end: chars.length, ...ink }]),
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
