import type { ColorVar, NodeId } from "@airdesign/doom"

import type { Emphasis } from "../block-props.js"
import type { TemplateNode } from "../block-tree.js"

export const directions = ["right", "down"] as const

const sites = { right: ["r", "l"], down: ["b", "t"] } as const

type Joins = {
  readonly name: string
  readonly from: string
  readonly to: string
  readonly direction: (typeof directions)[number]
  readonly emphasis: Emphasis
}

export type LineLook = {
  readonly colors: Readonly<Record<Emphasis, ColorVar>>
  readonly weights: Readonly<Record<Emphasis, `{${string}}`>>
  readonly head: "none" | "triangle"
}

const layerNamed = (name: string) => name as NodeId

export function lineLayer(
  { name, from, to, direction, emphasis }: Joins,
  { colors, weights, head }: LineLook,
): TemplateNode {
  const [out, into] = sites[direction]
  return {
    type: "shape",
    name,
    props: {
      strokes: [{ kind: "solid", color: { var: colors[emphasis] } }],
      stroke: { weight: weights[emphasis], align: "center", dash: "solid" },
      geometry: {
        kind: "line",
        start: { node: layerNamed(from), site: out },
        end: { node: layerNamed(to), site: into },
        route: "elbow",
        arrows: ["none", head],
      },
    },
  }
}
