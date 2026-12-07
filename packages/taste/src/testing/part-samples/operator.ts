import { columnFrame, gridFrame, originBox } from "../../block-tree.js"
import type { Kit } from "../../parts/define-part.js"
import type { Case, PartSample } from "./sample.js"

export function operatorSpecimens(kit: Kit): readonly PartSample[] {
  const cases: readonly (Case & { readonly left: string; readonly sign: string; readonly right: string })[] = [
    { left: "Stores", sign: "×", right: "Visits per store" },
    { left: "Savings less costs", sign: "=", right: "Net benefit", emphasis: "emphasised" },
    { left: "Benefits", sign: "−", right: "Costs", emphasis: "muted" },
    { left: "Support from our own team", sign: "vs", right: "Support from an outside vendor", hard: "Long text" },
    { left: "1,200", sign: "÷", right: "30", hard: "Empty text" },
    { left: "1,248.75", sign: "+", right: "325.25", hard: "Number text" },
  ]
  const operand = (name: string, text: string, align: string, col: number, emphasis: string) =>
    kit.part(
      "label",
      { name, text, size: "small", align, alignV: "center", figures: "tabular", emphasis },
      { cell: { row: 0, col }, sizing: { w: "fill", h: "fill" } },
    )
  return cases.map(({ left, sign, right, emphasis = "default", hard }) => {
    const props = { sign, emphasis }
    const operandEmphasis = emphasis === "muted" ? "muted" : "default"
    const gap = sign === "vs" ? 28 : 12
    return {
      props,
      hard,
      empty: hard === "Empty text",
      node: gridFrame(
        "Operator and operands",
        {
          box: originBox(456 + 2 * gap, 104),
          sizing: { w: "fixed", h: "fixed" },
          columns: [{ fr: 1 }, "hug" as const, { fr: 1 }],
          rows: [{ fr: 1 }],
          gap,
        },
        [
          operand("Left operand", left, "right", 0, operandEmphasis),
          columnFrame(
            "Operator track",
            { cell: { row: 0, col: 1 }, sizing: { w: "hug", h: "fill" }, align: "center-center" },
            [kit.part("operator", props)],
          ),
          operand("Right operand", right, "left", 2, operandEmphasis),
        ],
      ),
    }
  })
}
