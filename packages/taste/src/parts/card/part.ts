import type { ColorVar } from "@airdesign/doom"
import { choice, emphasis, emphases, text, type Emphasis } from "../../block-props.js"
import type { Child, TemplateNode } from "../../block-tree.js"
import { definePart } from "../define-part.js"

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

export const card = definePart({
  name: "card",
  group: "container",
  tier: "simple",
  props: { name: text("Card"), emphasis, corners: choice(["square", "round"], "square") },
  variants: emphases,
  settings: { fill: "background2", outline: "accent1", weight: "{part.card.weight}", radius: "{part.card.radius}" },
  build: ({ corners, ...props }, { radius, ...look }, content) => {
    const layer = cardLayer(props, corners === "round" ? { ...look, radius } : look, content)
    if (props.emphasis !== "emphasised") return layer
    return {
      ...layer,
      props: {
        ...layer.props,
        stroke: { ...layer.props.stroke, sides: { t: look.weight } },
      },
    }
  },
})
