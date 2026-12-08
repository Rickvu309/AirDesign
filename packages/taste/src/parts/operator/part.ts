import { choice, emphasis, emphases, text } from "../../block-props.js"
import { definePart } from "../define-part.js"
import { textLayer } from "../text-layer.js"
import { originBox } from "../../block-tree.js"

export const signs = ["×", "+", "−", "÷", "="] as const

export const operator = definePart({
  name: "operator",
  group: "connector",
  tier: "simple",
  props: { name: text("Operator"), sign: choice([...signs, "vs"], "="), emphasis },
  variants: emphases,
  settings: {
    width: "{part.operator.width}",
    style: "title",
    wordStyle: "heading",
    color: { var: "text2" },
    mutedOpacity: "{part.operator.faded}",
  },
  build: ({ name, sign, emphasis }, { width, wordStyle, mutedOpacity, ...look }) => {
    const word = sign === "vs"
    const layer = textLayer(
      { name, text: sign, emphasis, align: "center" },
      word ? { ...look, style: wordStyle, hug: true } : { ...look, alignV: "center" },
    )
    return {
      ...layer,
      props: {
        ...layer.props,
        ...(word ? {} : { box: originBox(width, 0), sizing: { w: "fixed", h: "fill" } }),
        ...(emphasis === "muted" ? { opacity: mutedOpacity } : {}),
      },
    }
  },
})
