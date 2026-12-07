import type { Kit } from "../../parts/define-part.js"
import type { Case, PartSample } from "./sample.js"

export function equationSpecimens(kit: Kit): readonly PartSample[] {
  const long = [
    { kind: "variable", text: "R" },
    { kind: "upright", text: " = (" },
    { kind: "variable", text: "n" },
    { kind: "upright", text: " × " },
    { kind: "variable", text: "v" },
    { kind: "upright", text: ") − (" },
    { kind: "variable", text: "c" },
    { kind: "upright", text: " + " },
    { kind: "variable", text: "f" },
    { kind: "upright", text: ")" },
  ]
  const cases: readonly (Case & { readonly terms?: readonly { readonly kind: string; readonly text: string }[] })[] = [
    { emphasis: "default" },
    { emphasis: "emphasised" },
    { emphasis: "muted" },
    { hard: "Long text", terms: long },
    { hard: "Number text", terms: [{ kind: "upright", text: "1,248 ÷ 4 = 312" }] },
  ]
  return cases.flatMap(({ hard, ...sample }) =>
    ["body", "heading", "title"].map((size, column) => {
      const props = {
        ...sample,
        size: size === "title" ? "heading" : size,
        weight: sample.emphasis === "emphasised" ? "bold" : "regular",
        align: "center",
      }
      const equation = kit.part("equation", props)
      const node =
        size === "title"
          ? { ...equation, props: { ...equation.props, text: { ...(equation.props?.text as object), style: size } } }
          : equation
      return { hard, props, node, column }
    }),
  )
}
