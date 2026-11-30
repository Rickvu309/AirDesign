import { type ColorVar, type NodeId, textFromMarkdown } from "@airdesign/doom"

import type { Emphasis } from "../block-props.js"
import type { TemplateNode } from "../block-tree.js"

export const directions = ["right", "down", "up", "left-up", "left-down", "right-up", "right-down"] as const

const sites = {
  right: ["r", "l"],
  down: ["b", "t"],
  up: ["t", "b"],
  "left-up": ["l", "b"],
  "left-down": ["l", "t"],
  "right-up": ["r", "b"],
  "right-down": ["r", "t"],
} as const

type Joins = {
  readonly name: string
  readonly from: string
  readonly to: string
  readonly direction: (typeof directions)[number]
  readonly emphasis: Emphasis
  readonly label?: string
}

export type LineLook = {
  readonly colors: Readonly<Record<Emphasis, ColorVar>>
  readonly weights: Readonly<Record<Emphasis, `{${string}}`>>
  readonly head: "none" | "triangle"
}

const layerNamed = (name: string) => name as NodeId
const centred = { align: "center" } as const

export function lineLayer(
  { name, from, to, direction, emphasis, label = "" }: Joins,
  { colors, weights, head }: LineLook,
): TemplateNode {
  const [out, into] = sites[direction]
  const words = textFromMarkdown(label, "caption")
  return {
    type: "shape",
    name,
    props: {
      ...(label === "" ? {} : { text: { ...words, resize: "widthAndHeight", paras: words.paras.map(() => centred) } }),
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
