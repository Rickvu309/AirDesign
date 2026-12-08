import type { Color, ColorVar } from "@airdesign/doom"
import { type TemplateNode, originBox } from "../block-tree.js"

type PointLook = {
  readonly size: `{${string}}`
  readonly paint: { readonly color: Color | `{${string}}` }
  readonly edge: { readonly weight: `{${string}}`; readonly color: ColorVar }
}

export function solidPoint(name: string, { size, paint, edge }: PointLook): TemplateNode {
  return {
    type: "shape",
    name,
    props: {
      geometry: { kind: "ellipse" },
      box: originBox(size, size),
      sizing: { w: "fixed", h: "fixed" },
      fills: [{ kind: "solid", ...paint }],
      strokes: [{ kind: "solid", color: { var: edge.color } }],
      stroke: { weight: edge.weight, align: "outside", dash: "solid" },
    },
  }
}
