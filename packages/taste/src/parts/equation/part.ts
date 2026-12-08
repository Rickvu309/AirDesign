import { BlockPropertyError, choice, emphasis, emphases, list, type Property, text } from "../../block-props.js"
import { definePart } from "../define-part.js"
import { aligns } from "../text-layer.js"

type Term = { readonly kind: "variable" | "upright"; readonly text: string }

const words = text("")
const term: Property<Term> = {
  type: 'an object with kind "variable" or "upright", and literal text on one line',
  default: { kind: "upright", text: " = " },
  accepts: (value): value is Term =>
    typeof value === "object" &&
    value !== null &&
    "kind" in value &&
    "text" in value &&
    (value.kind === "variable" || value.kind === "upright") &&
    words.accepts(value.text) &&
    value.text !== "" &&
    !/[\r\n\t]/u.test(value.text) &&
    Object.keys(value).length === 2,
}

export const equationTerms = list(
  term,
  [
    { kind: "variable", text: "R" },
    { kind: "upright", text: " = " },
    { kind: "variable", text: "n" },
    { kind: "upright", text: " × " },
    { kind: "variable", text: "v" },
    { kind: "upright", text: " − " },
    { kind: "variable", text: "c" },
  ],
  64,
)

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
