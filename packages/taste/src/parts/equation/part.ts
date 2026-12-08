import { BlockPropertyError, choice, emphasis, emphases, text } from "../../block-props.js"
import { definePart } from "../define-part.js"
import { aligns } from "../text-layer.js"
import { equationTerms } from "../equation-terms.js"

export const equation = definePart({
  name: "equation",
  group: "text",
  tier: "simple",
  props: {
    name: text("Equation"),
    terms: equationTerms,
    size: choice(["heading", "body"], "heading"),
    weight: choice(["regular", "bold"], "regular"),
    align: choice(aligns, "left"),
    emphasis,
  },
  variants: emphases,
  settings: {
    inset: "{part.equation.inset}",
    inks: { default: "text", emphasised: "text", muted: "text2" },
  },
  build: ({ name, terms, size, weight, align, emphasis }, { inset, inks }) => {
    const chars = terms.map((term) => term.text).join("")
    if (chars.trim() === "") throw new BlockPropertyError("terms", "equation: terms must contain visible text")
    let end = 0
    return {
      type: "shape",
      name,
      props: {
        geometry: { kind: "rect" },
        sizing: { w: "fill", h: "hug" },
        text: {
          chars,
          spans: terms.map(({ kind, text }) => {
            end += text.length
            return {
              end,
              ...(weight === "bold" ? { bold: true } : {}),
              italic: kind === "variable",
              color: { var: inks[emphasis] },
            }
          }),
          paras: [{ align }],
          style: size,
          resize: "height",
          alignV: "top",
          wrap: "none",
          padding: { t: 0, r: inset, b: 0, l: inset },
        },
      },
    }
  },
})
