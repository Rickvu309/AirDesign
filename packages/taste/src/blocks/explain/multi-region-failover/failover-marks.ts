import { type ColorVar, type TextStyleName } from "@airdesign/doom"
import type { Child, Place, TemplateNode, TemplateProps } from "../../../tree/index.js"
import { counts, drawBlock } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import type { ZonePart } from "../../../families/zones/index.js"

type Rect = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

const fixed = { w: "fixed", h: "fixed" } as const
const splitting = counts({ words: 3 })
const place = (box: Rect): Place => ({ box: { ...box, rotation: 0, flipH: false, flipV: false }, sizing: fixed })

const symbols: readonly (readonly [RegExp, string])[] = [
  [/front-door|balanc|gateway|cdn|cloudfront|route-?53|dns|traffic|elb|nginx/iu, "network"],
  [/aks|eks|gke|kubernetes|k8s|container|ecs|fargate|cloud-run/iu, "container"],
  [/sql|database|rds|aurora|cosmos|dynamo|postgres|mysql|spanner|mongo|redis|cache/iu, "database"],
  [/blob|storage|s3|backup|archive|bucket/iu, "archive"],
  [/queue|bus|sqs|sns|kafka|pubsub|event|rabbit/iu, "mail"],
  [/vm|compute|ec2|server|function|lambda|virtual/iu, "server"],
]

export function symbolOf({ icon = "", type }: ZonePart): string {
  const given = icon.trim()
  if (given !== "") return given.includes("/") ? given : `lucide/${given}`
  return `lucide/${symbols.find(([pattern]) => pattern.test(`${given} ${type}`))?.[1] ?? "box"}`
}

export const paint = (color: ColorVar, opacity = 1) => ({ kind: "solid" as const, color: { var: color }, opacity })

export function surface(name: string, box: Rect, look: TemplateProps, children: readonly Child[]): Child {
  const props: TemplateProps = { ...place(box), layout: { mode: "none" }, ...look }
  return drawBlock({ type: "frame", name, props, children: children as readonly TemplateNode[] })
}

export function icon(name: string, symbol: string, box: Rect, color: ColorVar, weight: number): Child {
  const props: TemplateProps = {
    ...place(box),
    geometry: { kind: "icon", name: symbol.includes("/") ? symbol : `lucide/${symbol}` },
    strokes: [paint(color)],
    ...(symbol.startsWith("lucide/") || !symbol.includes("/")
      ? { stroke: { weight, align: "center", dash: "solid" } }
      : {}),
  }
  return drawBlock({ type: "shape", name, props })
}

export type Words = { readonly name: string; readonly role: string; readonly tech: string }

export const wordsOf = ({ name, does, type, technology }: ZonePart): Words => ({
  name: name.trim(),
  role: does.trim(),
  tech: [...new Set([type.trim(), technology.trim()].filter((word) => word !== ""))].join(", "),
})

export type Measured = {
  readonly w: number
  readonly h: number
  readonly lines: readonly (readonly [string, number])[]
}

export function measured(words: Words, most: number, slack: number, share: number, kit: Kit): Measured {
  const rows: (readonly [string, string, TextStyleName])[] = [
    ["name", `**${words.name}**`, "body"],
    ...(words.role === "" ? [] : [["role", words.role, "caption"] as const]),
    ...(words.tech === "" ? [] : [["tech", words.tech, "caption"] as const]),
  ]
  const sizes = rows.map(([, text, style]) => {
    const wide = kit.labelSize(text, style)
    return wide.w <= most ? wide : kit.labelSize(text, style, most)
  })
  return {
    w: Math.ceil(Math.max(...sizes.map(({ w }) => w)) * (1 + share)) + slack,
    h: Math.ceil(sizes.reduce((sum, { h }) => sum + h, 0)),
    lines: rows.map(([row], at) => [row, Math.ceil(sizes[at]!.h)] as const),
  }
}

export function saysLines(says: string, split: boolean): readonly string[] {
  const words = says
    .trim()
    .split(/\s+/u)
    .filter((word) => word !== "")
  if (words.length === 0) return []
  if (!split || words.length < splitting.words) return [words.join(" ")]
  const half = words.join(" ").length / 2
  const cut = words
    .map((_, at) => at)
    .slice(1)
    .reduce((best, at) =>
      Math.abs(words.slice(0, at).join(" ").length - half) < Math.abs(words.slice(0, best).join(" ").length - half)
        ? at
        : best,
    )
  return [words.slice(0, cut).join(" "), words.slice(cut).join(" ")]
}

export type FailoverSizes = {
  readonly tile: number
  readonly tileMost: number
  readonly tileMid: number
  readonly tileLeast: number
  readonly posterTile: number
  readonly textGap: number
  readonly textMost: number
  readonly textSteps: readonly number[]
  readonly slack: number
  readonly share: number
  readonly head: number
  readonly symbol: number
  readonly symbolWeight: number
  readonly outline: number
  readonly lostOutline: number
  readonly outlineWeight: number
  readonly failed: number
  readonly statusInset: number
  readonly statusGap: number
  readonly clear: number
  readonly pad: number
  readonly tab: number
  readonly status: number
  readonly regionGap: number
  readonly ordinary: number
  readonly lit: number
  readonly end: number
}
