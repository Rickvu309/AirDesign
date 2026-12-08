import { list, type Property, text } from "../block-props.js"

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
