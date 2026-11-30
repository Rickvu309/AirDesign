import { choice, emphasis, emphases, text } from "../block-props.js"
import { definePart } from "./define-part.js"
import { textLayer } from "./text-layer.js"

export const signs = ["×", "+", "−", "÷", "="] as const

export const operator = definePart({
  name: "operator",
  group: "connector",
  tier: "simple",
  props: { name: text("Operator"), sign: choice(signs, "="), emphasis },
  variants: emphases,
  settings: { width: "{part.operator.width}", style: "title", color: { var: "text2" } },
  build: ({ name, sign, emphasis }, { width, ...look }) => {
    const layer = textLayer({ name, text: sign, emphasis, align: "center" }, { ...look, alignV: "center" })
    return {
      ...layer,
      props: {
        ...layer.props,
        box: { x: 0, y: 0, w: width, h: 0, rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "fill" },
      },
    }
  },
})
