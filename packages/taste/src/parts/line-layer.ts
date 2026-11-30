import { type ColorVar, type NodeId, textFromMarkdown } from "@airdesign/doom"

import type { Emphasis } from "../block-props.js"
import type { TemplateNode } from "../block-tree.js"

export const directions = [
  "right",
  "left",
  "down",
  "up",
  "left-up",
  "left-down",
  "right-up",
  "right-down",
  "up-left",
  "up-right",
  "down-left",
  "down-right",
] as const

const sites = {
  right: ["r", "l"],
  left: ["l", "r"],
  down: ["b", "t"],
  up: ["t", "b"],
  "left-up": ["l", "b"],
  "left-down": ["l", "t"],
  "right-up": ["r", "b"],
  "right-down": ["r", "t"],
  "up-left": ["t", "r"],
  "up-right": ["t", "l"],
  "down-left": ["b", "r"],
  "down-right": ["b", "l"],
} as const

export const lineEnds = ["touch", "clear"] as const

type Joins = {
  readonly name: string
  readonly from: string
  readonly to: string
  readonly direction: (typeof directions)[number]
  readonly emphasis: Emphasis
  readonly label?: string
  readonly ends?: (typeof lineEnds)[number]
}

export type LineLook = {
  readonly colors: Readonly<Record<Emphasis, ColorVar>>
  readonly weights: Readonly<Record<Emphasis, `{${string}}`>>
  readonly head: "none" | "triangle"
  readonly route?: "elbow" | "curve"
  readonly gap?: `{${string}}`
}

const layerNamed = (name: string) => name as NodeId
const centred = { align: "center" } as const

export function lineLayer(
  { name, from, to, direction, emphasis, label = "", ends = "touch" }: Joins,
  { colors, weights, head, route = "elbow", gap }: LineLook,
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
        route,
        arrows: ["none", head],
        ...(ends === "clear" && gap !== undefined ? { gap } : {}),
      },
    },
  }
}
