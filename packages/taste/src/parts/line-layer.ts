import { type ColorVar, type Geometry, type NodeId, textFromMarkdown } from "@airdesign/doom"

import type { Emphasis } from "../tree/index.js"
import type { TemplateNode } from "../tree/index.js"

export const architectureInk = {
  color: "accent2",
  weight: "{stroke.heavy}",
  outline: "{stroke.thin}",
} as const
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
  "left-right",
  "left-left",
  "right-right",
  "up-up",
  "down-down",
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
  "left-right": ["l", "r"],
  "left-left": ["l", "l"],
  "right-right": ["r", "r"],
  "up-up": ["t", "t"],
  "down-down": ["b", "b"],
} as const

export const landings = ["middle", "first-third", "last-third"] as const

export const lineEnds = ["touch", "clear"] as const
export const anchorSites = ["direction", "t", "r", "b", "l", "c"] as const

type Joins = {
  readonly name: string
  readonly from: string
  readonly to: string
  readonly direction: (typeof directions)[number]
  readonly emphasis: Emphasis
  readonly label?: string
  readonly labelPosition?: "middle" | "near-head"
  readonly departure?: (typeof landings)[number]
  readonly landing?: (typeof landings)[number]
  readonly heads?: "one" | "both"
  readonly ends?: (typeof lineEnds)[number]
  readonly fromSite?: (typeof anchorSites)[number]
  readonly toSite?: (typeof anchorSites)[number]
}

type LineMark = Extract<Geometry, { kind: "line" }>["arrows"][number]

type LineLook = {
  readonly colors: Readonly<Record<Emphasis, ColorVar>>
  readonly weights: Readonly<Record<Emphasis, `{${string}}`>>
  readonly head: LineMark
  readonly tail?: LineMark
  readonly dash?: "solid" | "dash"
  readonly route?: "straight" | "elbow" | "curve"
  readonly gap?: `{${string}}`
  readonly nearHead?: number
  readonly landing?: Readonly<Record<Exclude<(typeof landings)[number], "middle">, number>>
}

const layerNamed = (name: string) => name as NodeId
const centred = { align: "center" } as const

export function lineLayer(
  {
    name,
    from,
    to,
    direction,
    emphasis,
    label = "",
    labelPosition = "middle",
    departure = "middle",
    landing = "middle",
    heads = "one",
    ends = "touch",
    fromSite = "direction",
    toSite = "direction",
  }: Joins,
  { colors, weights, head, tail, dash = "solid", route = "elbow", gap, nearHead, landing: ports }: LineLook,
): TemplateNode {
  const [out, into] = sites[direction]
  const words = textFromMarkdown(label, "caption")
  return {
    type: "shape",
    name,
    props: {
      ...(label === "" ? {} : { text: { ...words, resize: "widthAndHeight", paras: words.paras.map(() => centred) } }),
      strokes: [{ kind: "solid", color: { var: colors[emphasis] } }],
      stroke: { weight: weights[emphasis], align: "center", dash },
      geometry: {
        kind: "line",
        start: {
          node: layerNamed(from),
          site: fromSite === "direction" ? out : fromSite,
          ...(departure === "middle" || ports === undefined ? {} : { along: ports[departure] }),
        },
        end: {
          node: layerNamed(to),
          site: toSite === "direction" ? into : toSite,
          ...(landing === "middle" || ports === undefined ? {} : { along: ports[landing] }),
        },
        route,
        arrows: [tail ?? (heads === "both" ? head : "none"), head],
        ...(labelPosition === "near-head" && nearHead !== undefined ? { labelAt: nearHead } : {}),
        ...(ends === "clear" && gap !== undefined ? { gap } : {}),
      },
    },
  }
}
