import {
  type Child,
  drawBlock,
  type LayoutFrame,
  type TemplateNode,
  type TemplateProps,
  quote,
} from "../../../tree/index.js"
import { keysFor, type ZonePart } from "../../../families/zones/index.js"
import type { ZoneLink } from "../../../families/zones/index.js"

export type PlaneLinks = {
  readonly configuration: readonly ZoneLink[]
  readonly telemetry: readonly ZoneLink[]
  readonly traffic: readonly ZoneLink[]
}

type Look = { readonly dash: "solid" | "dash" | "dot"; readonly heavy: boolean }

export function planeLinks(
  parts: readonly ZonePart[],
  zones: readonly string[],
  { configuration, telemetry, traffic }: PlaneLinks,
): ReadonlyMap<string, Look> {
  const layers = [...new Set(parts.map(({ layer }) => layer.trim()))]
  const keyFor = keysFor(
    parts,
    layers,
    zones.map((name) => ({ name, icon: "" })),
  )
  const named = (links: readonly ZoneLink[], look: Look) =>
    links.map(({ from, to }) => [`${keyFor(from)} to ${keyFor(to)}`, look] as const)
  return new Map([
    ...named(configuration, { dash: "dash", heavy: false }),
    ...named(telemetry, { dash: "dot", heavy: false }),
    ...named(traffic, { dash: "solid", heavy: true }),
  ])
}

export type Heavy = Required<Pick<TemplateProps, "stroke" | "strokes">>

function restyled(node: TemplateNode, { dash, heavy }: Look, request: Heavy): Child {
  const stroke = node.props?.stroke
  if (typeof stroke !== "object") throw new Error(`${quote(node.name)} needs a stroke`)
  const { type, name, props, children } = node
  return drawBlock({
    type,
    name,
    props: {
      ...props,
      stroke: heavy ? request.stroke : { ...stroke, dash },
      ...(heavy ? { strokes: request.strokes } : {}),
    },
    ...(children === undefined ? {} : { children }),
  })
}

export function dashLinks(frame: LayoutFrame, looks: ReadonlyMap<string, Look>, request: Heavy): LayoutFrame {
  const visit = (node: Child): Child => {
    const look = looks.get(node.name)
    if (look !== undefined && node.type === "shape") return restyled(node, look, request)
    if (node.type !== "frame" || !("children" in node) || node.children === undefined) return node
    const children = (node.children as readonly Child[]).map(visit)
    return children.every((child, at) => child === node.children![at]) ? node : { ...node, children }
  }
  return visit(frame) as LayoutFrame
}
