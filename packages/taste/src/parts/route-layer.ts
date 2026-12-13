import type { Emphasis, TemplateNode } from "../tree/index.js"
import { lineLayer } from "./line-layer.js"

type Ref = `{${string}}`

type RouteLook = {
  readonly colors: { readonly default: "text2"; readonly emphasised: "accent1"; readonly muted: "text2" }
  readonly weights: { readonly [emphasis in Emphasis]: Ref }
  readonly failed: Ref
  readonly radius: Ref
  readonly gap: Ref
  readonly landing?: Parameters<typeof lineLayer>[1]["landing"]
}

type Joins = Parameters<typeof lineLayer>[0]

export function routeLayer(
  joins: Joins & { readonly route: "straight" | "elbow" | "curve" },
  { colors, weights, failed, radius, gap, landing }: RouteLook,
): TemplateNode {
  const { route, emphasis } = joins
  const broken = emphasis === "muted"
  const line = lineLayer(joins, {
    colors,
    weights,
    head: "triangle",
    route,
    gap,
    ...(landing === undefined ? {} : { landing }),
    ...(broken ? { dash: "dash" } : {}),
  })
  const text = line.props?.text
  const strokes = broken
    ? [{ kind: "solid", color: { var: colors.muted }, opacity: failed } as const]
    : line.props?.strokes
  const props = { ...line.props, radius, ...(strokes === undefined ? {} : { strokes }) }
  if (typeof text !== "object") return { ...line, props }
  const split = text.chars.indexOf("\n")
  const action = split < 0 ? text.chars.length : split
  const quiet = { var: "text2" } as const
  const lead = (lit: Emphasis) =>
    lit === "emphasised"
      ? { end: action, bold: true, color: { var: "accent1" as const } }
      : { end: action, color: quiet }
  const spans = [lead(emphasis), ...(split < 0 ? [] : [{ end: text.chars.length, color: quiet }])]
  return { ...line, props: { ...props, text: { ...text, spans } } }
}
