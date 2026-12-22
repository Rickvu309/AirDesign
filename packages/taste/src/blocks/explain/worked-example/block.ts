import { pastMost, advise, BlockPropertyError, filled, items, keysOf, text, counts } from "../../../tree/index.js"
import { type LayoutFrame, originBox } from "../../../tree/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { flat } from "../../../families/graphs/index.js"

const count = counts({ min: 2, max: 6 })
const advice = "Split at a meaningful intermediate result and repeat it at the start of the continuation."
const refuse = (field: string, reason: string): never => {
  throw new BlockPropertyError(field, `worked-example: ${field}: ${reason}. ${advice}`)
}

const terms = (expression: string) =>
  expression
    .split(/(?<!\p{L})(\p{L})(?!\p{L})/u)
    .filter(Boolean)
    .map((text) => ({
      kind: /^\p{L}$/u.test(text) ? "variable" : "upright",
      text,
    }))

const column = { mode: "column", gap: "{gap.related}", padding: flat, align: "top-left" } as const
const hug = { w: "fill", h: "hug" } as const

export const workedExample = defineBlock({
  name: "worked-example",
  evidence: ["An example of a method, code, API exchange or shortcut"],
  purpose: "Teach one method with a problem, numbered transformations, and a result.",
  guidance:
    "Name what to solve for in heading and give the starting expression in problem. Supply two to six steps with equation and operation text. Put each new equation beside the operation that produces it. Use a new line only for a meaningful continuation of a long equation. The last step gives the result. Use check for a brief verification. Add errorStep only to show a wrong expression for discussion.",
  layout: "sequence",
  minimum: { w: "{sizing.workedExample.minimum.w}", h: "{sizing.workedExample.minimum.h}" },
  advice,
  props: {
    heading: filled("Solve for y by keeping both sides equal"),
    problem: filled("5(y + 2) = 3(y + 2) + 8"),
    steps: items(
      ["equation", "operation"],
      [
        { equation: "5y + 10 = 3y + 6 + 8", operation: "Expand both sides" },
        { equation: "5y + 10 = 3y + 14", operation: "Add 6 and 8" },
        { equation: "2y + 10 = 14", operation: "Subtract 3y from both sides" },
        { equation: "2y = 4", operation: "Subtract 10 from both sides" },
        { equation: "y = 2", operation: "Divide both sides by 2" },
      ],
      { ...count, deferMax: true, least: 1 },
      [],
      advice,
    ),
    check: text("5(2 + 2) = 20 and 3(2 + 2) + 8 = 20"),
    errorStep: text(""),
  },
  variants: [],
  build: ({ heading, problem, steps, check, errorStep }, kit) => {
    const equation = (name: string, value: string, bold = false) =>
      kit.part("equation", { name, terms: terms(value), size: "body", weight: bold ? "bold" : "regular" })

    pastMost("steps", steps.length, count.max, { things: "steps", reads: "a worked example", fix: advice })
    if (steps.length < count.min)
      advise(
        "steps",
        "block-count",
        "one step shows no method. Add the steps between the problem and the result, each with its operation.",
      )
    const keys = keysOf(steps.map(({ equation }) => equation))
    const rows = steps.map(({ equation: expression, operation }, at): LayoutFrame => {
      const number = at + 1
      const lines = expression.split(/\r\n?|\n/u)
      if (lines.some((line) => line.trim() === "" || line.includes("\t")) || operation.trim() === "")
        refuse("steps", "give each step an equation and an operation")
      const result = at === steps.length - 1
      return {
        type: "frame",
        name: `Work step: ${keys[at]!}`,
        props: {
          sizing: hug,
          layout: { ...column, mode: "row" },
        },
        children: [
          kit.part("marker-number", {
            name: "Step number",
            number,
            emphasis: result ? "emphasised" : "muted",
          }),
          {
            type: "frame",
            name: "Work",
            props: {
              box: originBox("{sizing.workedExample.equation}", 0),
              sizing: { w: "fixed", h: "hug" },
              layout: { ...column, gap: 0 },
            },
            children: lines.map((line, index) =>
              equation(index === 0 ? "Work equation" : `Continuation ${String(index)}`, line, result),
            ),
          },
          kit.part("label", { name: "Operation", text: operation, emphasis: "muted" }),
        ],
      }
    })

    if (errorStep !== "" && !filled("").accepts(errorStep))
      refuse("errorStep", "give one wrong equation for discussion")

    return {
      type: "frame",
      name: "Worked example",
      props: {
        box: originBox("{layout.region.workedExample.w}", "{layout.region.workedExample.h}"),
        sizing: { w: "fixed", h: "hug" },
        layout: { ...column, gap: "{gap.group}" },
      },
      children: [
        {
          type: "frame",
          name: "Problem",
          props: { sizing: hug, layout: column },
          children: [kit.part("header", { name: "Heading", text: heading }), equation("Starting equation", problem)],
        },
        {
          type: "frame",
          name: "Solution",
          props: { sizing: hug, layout: { ...column, gap: "{gap.related}" } },
          children: rows,
        },
        ...(check.trim() === "" ? [] : [kit.part("label", { name: "Verification", text: `Check: ${check}` })]),
        ...(errorStep === ""
          ? []
          : [
              kit.part("callout", {
                name: "Discussion",
                title: "Why does this step change the answer?",
                terms: terms(errorStep),
              }),
            ]),
      ],
    }
  },
})
