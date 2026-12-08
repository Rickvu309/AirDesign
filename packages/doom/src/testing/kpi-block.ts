import type { TreeNode } from "../history/doom-tree.js"
import type { ColorVar } from "../model/paint.js"
import { spot, words } from "./doom-fixtures-art.js"

export type KpiProps = { readonly value: string; readonly label: string; readonly delta?: string }

export const solid = (color: ColorVar) => [{ kind: "solid" as const, color: { var: color } }]

export function kpi(props: KpiProps): TreeNode {
  const delta: readonly TreeNode[] =
    props.delta === undefined
      ? []
      : [{ type: "shape", name: "Delta", props: { box: spot(24, 200, 352, 40), text: words(props.delta) } }]
  return {
    type: "frame",
    name: "KPI",
    props: {
      box: spot(0, 0, 400, props.delta === undefined ? 200 : 260),
      fills: solid("background2"),
      origin: { block: "kpi", props },
    },
    children: [
      {
        type: "frame",
        name: "Figures",
        props: { box: spot(0, 0, 400, 180) },
        children: [
          {
            type: "shape",
            name: "Value",
            props: { box: spot(24, 24, 352, 96), text: words(props.value), fills: solid("accent1") },
          },
          { type: "shape", name: "Label", props: { box: spot(24, 132, 352, 40), text: words(props.label) } },
        ],
      },
      ...delta,
    ],
  }
}
