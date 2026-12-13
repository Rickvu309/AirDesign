import { drawBlock, fixedFacts, type Child, type LayoutFrame, type Place } from "../../tree/index.js"
import type { Kit } from "../../parts/index.js"
import { keysFor, lineInLanes, type Channel, type ZonePart } from "../zones/index.js"
import { type Anatomy, serviceStack, stackHeight } from "./service-tile.js"

const fixed = { w: "fixed", h: "fixed" } as const

export const rowBox = (w: number, h: number, x = 0, y = 0) => ({ x, y, w, h, rotation: 0, flipH: false, flipV: false })

export const rowPlace = (w: number, h: number, x: number, y: number): Place => ({
  box: rowBox(w, h, x, y),
  sizing: fixed,
  absolute: true,
})

function kindAndTechnology({ name, type, technology }: ZonePart) {
  const kind = type.trim()
  const said = `${name} ${technology}`.toLowerCase()
  const shown = kind === "" || said.includes(kind.toLowerCase()) ? "" : kind
  return [shown, technology.trim()].filter((each) => each !== "").join(", ")
}

export function serviceRow(
  parts: readonly ZonePart[],
  kit: Kit,
  {
    width,
    anatomy,
    tile,
    inset,
    centers,
    text: textWidth,
  }: {
    readonly width: number
    readonly anatomy: Anatomy
    readonly tile: number
    readonly inset: number
    readonly centers?: readonly number[]
    readonly text?: number
  },
) {
  const layers = parts.map(({ layer }) => layer.trim())
  const name = keysFor(parts, layers)
  const pitch = parts.length < 2 ? width : width / parts.length
  const text = textWidth ?? Math.max(tile, pitch - kit.number("{space.300}"))
  const center = (at: number) => centers?.[at] ?? (parts.length < 2 ? width / 2 : pitch * (at + fixedFacts.half))
  const service = (part: ZonePart, lit: boolean) => ({
    key: name(part.name),
    name: part.text?.trim() || part.name,
    role: part.does,
    technology: kindAndTechnology(part),
    icon: part.icon ?? "",
    lit,
  })
  return {
    tile,
    text,
    w: width,
    center,
    left: (at: number) => center(at) - tile / 2,
    right: (at: number) => center(at) + tile / 2,
    name,
    h: Math.max(...parts.map((part) => stackHeight(kit, service(part, false), anatomy, text, tile) - tile)),
    stacks: (top: number, lit: readonly string[] = []) =>
      parts.flatMap((part, at) =>
        serviceStack(kit, service(part, lit.includes(part.name)), anatomy, {
          center: center(at),
          top,
          width: text,
          tile,
          inset,
        }),
      ),
  }
}

export function rowFrame(name: string, w: number, h: number, children: LayoutFrame["children"]): LayoutFrame {
  return {
    type: "frame",
    name,
    props: { box: rowBox(w, h), sizing: fixed, layout: { mode: "none" } },
    children,
  }
}

export function rowRoute(
  kit: Kit,
  props: Readonly<Record<string, unknown>>,
  channels: readonly Channel[],
  { along, lit }: { readonly along?: number | readonly [number, number]; readonly lit?: number } = {},
): Child {
  const arrow = kit.part("arrow", { route: "elbow", ends: "clear", ...props })
  const stroke = arrow.props?.stroke
  const words = arrow.props?.text
  const geometry = arrow.props?.geometry
  if (typeof geometry !== "object" || geometry.kind !== "line" || !("start" in geometry))
    throw new Error("A service route needs line geometry")
  const decorated = {
    ...arrow,
    props: {
      ...arrow.props,
      ...(lit !== undefined && props.emphasis === "emphasised" && typeof stroke === "object"
        ? { stroke: { ...stroke, weight: lit } }
        : {}),
      ...(props.emphasis === "emphasised" && typeof words === "object" && words.chars !== ""
        ? {
            text: {
              ...words,
              spans: [{ end: words.chars.length, bold: true, color: { var: "accent1" as const } }],
            },
          }
        : {}),
    },
  } as typeof arrow
  if (channels.length > 0 && typeof along !== "object")
    return lineInLanes(decorated, channels, along === undefined ? {} : { along })
  const [from, to] = along === undefined ? [] : typeof along === "number" ? [along, along] : along
  const at = (end: unknown, value: number | undefined) =>
    value === undefined || typeof end !== "object" ? end : { ...end, along: value }
  return drawBlock({
    type: decorated.type,
    name: decorated.name,
    props: {
      ...decorated.props,
      geometry: {
        ...geometry,
        ...(channels.length === 0 ? {} : { channels }),
        start: at(geometry.start, from),
        end: at(geometry.end, to),
      } as typeof geometry,
    },
  })
}

const steps = {
  widest: "{sizing.zonePoster.fill.widest}",
  wider: "{sizing.zonePoster.fill.wider}",
  wide: "{sizing.zonePoster.fill.wide}",
} as const

export function grownKits(
  kit: Kit,
  grown: readonly `{${string}}`[],
  levels: readonly (keyof typeof steps)[] = ["widest", "wider", "wide"],
): readonly Kit[] {
  return levels.map((level) => {
    const scale = kit.number(steps[level])
    return {
      ...kit,
      number: (reference) =>
        grown.includes(reference) ? Math.round(kit.number(reference) * scale) : kit.number(reference),
    }
  })
}
