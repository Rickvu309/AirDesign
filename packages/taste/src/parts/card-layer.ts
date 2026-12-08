import type { ColorVar } from "@airdesign/doom"
import { type Emphasis } from "../block-props.js"
import type { Child, TemplateNode } from "../block-tree.js"

export function cardLayer(
  { name, emphasis }: { name: string; emphasis: Emphasis },
  {
    fill,
    outline,
    weight,
    radius,
  }: { fill: ColorVar; outline: ColorVar; weight: `{${string}}`; radius?: `{${string}}` },
  content: readonly Child[],
) {
  return {
    type: "frame",
    name,
    props: {
      ...(radius === undefined ? {} : { radius }),
      fills: [{ kind: "solid", color: { var: fill } }],
      strokes: emphasis === "emphasised" ? [{ kind: "solid", color: { var: outline } }] : [],
      stroke: { weight, align: "inside", dash: "solid" },
    },
    children: content,
  } satisfies TemplateNode
}
