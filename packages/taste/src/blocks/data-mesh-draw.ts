import { type Child, drawBlock, type LayoutFrame } from "../block-tree.js"
import type { MeshElement } from "../data-mesh-sample.js"
import type { Kit } from "../parts/define-part.js"
import type { LegendEntry } from "../parts/legend.js"
import type { Domain } from "./data-mesh-model.js"
import { rowBox, rowPlace } from "./service-row.js"
import { laneArrow } from "./zone-links.js"

export type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
export type Card = Box & { readonly name: string; readonly props: Readonly<Record<string, string>> }
export type Zone = Box & { readonly name: string; readonly icon: string; readonly cards: readonly Card[] }
export type Wire = {
  readonly name: string
  readonly from: Card
  readonly to: Card
  readonly reads: boolean
  readonly fromSide: "left" | "right"
}

export type Given = Readonly<
  Record<
    | "pad"
    | "gutter"
    | "stack"
    | "port"
    | "between"
    | "band"
    | "card"
    | "posterCard"
    | "least"
    | "room"
    | "edge"
    | "poster",
    number
  >
>
export type Sizes = ReturnType<typeof sizesOf>

export function sizesOf(kit: Kit, given: Given) {
  const inset = kit.number("{part.boundary.zone.inset}")
  const heading = Math.max(kit.number("{part.boundary.zone.icon}"), kit.labelSize("Domain", "label").h)
  return {
    ...given,
    inset,
    top: inset + heading + kit.number("{part.boundary.zone.gap}"),
    textInset: kit.number("{part.node.inset.detail}"),
  }
}

export function headingWidth(name: string, icon: string, kit: Kit, sizes: Sizes) {
  const mark =
    icon === "" || kit.icons === "none"
      ? 0
      : kit.number("{part.boundary.zone.icon}") + kit.number("{part.boundary.zone.iconGap}")
  return Math.ceil(kit.labelSize(name, "label").w) + mark + 2 * sizes.inset
}

const lines = (...each: readonly string[]) => each.filter((line) => line.trim() !== "").join("\n")

export const sourceFits = (domains: readonly Domain[], width: number, kit: Kit, sizes: Sizes) =>
  domains.every(
    ({ source }) =>
      source.technology.trim() !== "" &&
      kit.labelSize(`[Source: ${source.technology.trim()}]`, "caption").w <= width - 2 * sizes.textInset,
  )

export function cardProps(part: MeshElement, typed = false): Readonly<Record<string, string>> {
  return {
    text: part.name.trim(),
    type: typed ? "Source" : "",
    technology: part.technology.trim(),
    does: part.does.trim(),
  }
}

export const productProps = (domain: Domain) => ({
  text: domain.product.name.trim(),
  type: "",
  technology: "",
  does: lines(`Owner: ${domain.owner}`, domain.product.does),
})
export const portProps = (domain: Domain) => ({ text: `Port: ${domain.port}`, type: "", technology: "", does: "" })
export const portName = (domain: Domain) => `${domain.product.name.trim()} port`

export function heightOf(props: Readonly<Record<string, string>>, width: number, kit: Kit, sizes: Sizes) {
  const kind = [props.type, props.technology].filter((each) => each !== "").join(": ")
  const plain = kind === "" && props.does === ""
  const words = plain ? props.text! : lines(`**${props.text!}**`, kind === "" ? "" : `[${kind}]`, props.does!)
  return Math.ceil(kit.labelSize(words, "caption", width - 2 * sizes.textInset).h + 2 * sizes.textInset)
}

export const card = (name: string, props: Readonly<Record<string, string>>, box: Box): Card => ({ name, props, ...box })

function fixedText(node: ReturnType<Kit["part"]>): Child {
  const words = node.props?.text
  return typeof words !== "object"
    ? node
    : drawBlock({ type: node.type, name: node.name, props: { ...node.props, text: { ...words, resize: "fixed" } } })
}

function drawCard(kit: Kit, { name, props, x, y, w, h }: Card, origin: { x: number; y: number }): Child {
  const port = name.endsWith(" port") && props.text!.startsWith("Port: ")
  return fixedText(
    kit.part(
      "node",
      { name, ...props, size: "detail", align: "center", ...(port ? { tone: "light", weight: "regular" } : {}) },
      rowPlace(w, h, x - origin.x, y - origin.y),
    ),
  )
}

export function drawZone(kit: Kit, zone: Zone, sizes: Sizes): Child {
  const origin = { x: zone.x + sizes.inset, y: zone.y + sizes.top }
  const holds: LayoutFrame = {
    type: "frame",
    name: `${zone.name} holds`,
    props: {
      box: rowBox(zone.w - 2 * sizes.inset, zone.h - sizes.top - sizes.inset),
      sizing: { w: "fixed", h: "fixed" },
      layout: { mode: "none" },
    },
    children: zone.cards.map((each) => drawCard(kit, each, origin)),
  }
  return kit.part(
    "boundary",
    { name: zone.name, outline: "zone", icon: kit.icons === "none" ? "" : zone.icon },
    { ...rowPlace(zone.w, zone.h, zone.x, zone.y), children: [holds] },
  )
}

export function drawBand(
  kit: Kit,
  name: string,
  parts: readonly MeshElement[],
  width: number,
  sizes: Sizes,
  { y, cardW }: { readonly y: number; readonly cardW: number },
): { readonly child: Child; readonly h: number } {
  const titleW = kit.number("{part.boundary.title}")
  const inset = kit.number("{part.boundary.inset}")
  const cards = parts.map((part) => {
    const props = {
      text: lines(`**${part.name.trim()}**`, part.technology.trim()).replace("\n", ": "),
      type: "",
      technology: "",
      does: part.does.trim(),
    }
    const most = Math.floor((width - titleW - 2 * (inset + inset)) / parts.length) - sizes.between
    const words = Math.ceil(kit.labelSize(props.text, "caption").w) + 2 * sizes.textInset
    return { part, props, w: Math.max(cardW, Math.min(words, most)) }
  })
  const cardH = Math.max(...cards.map(({ props, w }) => heightOf(props, w, kit, sizes)))
  const h = 2 * inset + Math.max(cardH, Math.ceil(kit.labelSize(name, "label", titleW).h))
  const child = kit.part(
    "boundary",
    { name, outline: "dashed" },
    {
      ...rowPlace(width, h, 0, y),
      children: cards.map(({ part, props, w }) =>
        kit.part(
          "node",
          { name: part.name.trim(), ...props, size: "detail", align: "center", weight: "regular" },
          { box: rowBox(w, cardH), sizing: { w: "fixed", h: "fixed" } },
        ),
      ),
    },
  )
  return { child, h }
}

function elbow(arrow: ReturnType<Kit["part"]>): ReturnType<Kit["part"]> {
  const geometry = arrow.props?.geometry
  if (typeof geometry !== "object" || geometry.kind !== "line") return arrow
  return { ...arrow, props: { ...arrow.props, geometry: { ...geometry, route: "elbow" } } }
}

const centre = (box: Box, along: number) => box.y + along * box.h

function groupBy<T, K>(list: readonly T[], keyOf: (item: T) => K): readonly (readonly T[])[] {
  const groups = new Map<K, T[]>()
  for (const item of list) groups.set(keyOf(item), [...(groups.get(keyOf(item)) ?? []), item])
  return [...groups.values()]
}

export function drawWires(
  kit: Kit,
  wires: readonly Wire[],
  gutters: ReadonlyMap<Wire, Box>,
  { edge }: Sizes,
): readonly Child[] {
  const fromAlong = new Map<Wire, number>()
  const toAlong = new Map<Wire, number>()
  const share = (end: "from" | "to", into: Map<Wire, number>) => {
    const other = end === "from" ? "to" : "from"
    for (const group of groupBy(wires, (wire) => `${wire[end].name}:${wire.fromSide}`)) {
      const sorted = group.toSorted((a, b) => centre(a[other], 1 / 2) - centre(b[other], 1 / 2))
      sorted.forEach((wire, at) => into.set(wire, (at + 1) / (sorted.length + 1)))
    }
  }
  share("from", fromAlong)
  share("to", toAlong)
  const alone = (wire: Wire, end: "from" | "to") =>
    wires.filter((other) => other[end] === wire[end] && other.fromSide === wire.fromSide).length === 1
  for (const wire of wires) {
    if (!alone(wire, "from") || !alone(wire, "to")) continue
    const top = Math.max(wire.from.y + edge * wire.from.h, wire.to.y + edge * wire.to.h)
    const bottom = Math.min(wire.from.y + (1 - edge) * wire.from.h, wire.to.y + (1 - edge) * wire.to.h)
    if (top > bottom) continue
    const level = Math.round((top + bottom) / 2)
    fromAlong.set(wire, (level - wire.from.y) / wire.from.h)
    toAlong.set(wire, (level - wire.to.y) / wire.to.h)
  }
  const lanes = new Map<Wire, number>()
  for (const list of groupBy(wires, (wire) => gutters.get(wire)!)) {
    const gutter = gutters.get(list[0]!)!
    const keyed = list.map((wire) => {
      const start = centre(wire.from, fromAlong.get(wire)!)
      const end = centre(wire.to, toAlong.get(wire)!)
      return { wire, key: end > start ? -start : start }
    })
    keyed.sort((a, b) => a.key - b.key)
    keyed.forEach(({ wire }, at) => {
      const depth = ((at + 1) * gutter.w) / (keyed.length + 1)
      lanes.set(wire, wire.fromSide === "left" ? gutter.x + depth : gutter.x + gutter.w - depth)
    })
  }
  return wires.map((wire) => {
    const arrow = kit.part("arrow", {
      name: wire.name,
      from: wire.from.name,
      to: wire.to.name,
      direction: wire.fromSide === "left" ? "right" : "left",
      emphasis: wire.reads ? "emphasised" : "default",
      ...(wire.reads ? {} : { message: "reply" }),
    })
    return laneArrow(elbow(arrow), [{ axis: "x", at: lanes.get(wire)! }], {
      from: fromAlong.get(wire)!,
      to: toAlong.get(wire)!,
      labelAt: undefined,
    })
  })
}

export function keyOf(kit: Kit): Child {
  const entries: LegendEntry[] = [
    { part: "arrow", props: { emphasis: "emphasised" }, words: "Reads through a port" },
    { part: "arrow", props: { message: "reply" }, words: "Registers in the catalogue" },
    { part: "swatch", props: { mark: "group" }, words: "Domain or shared zone" },
  ]
  return kit.part("legend", { name: "Key", entries, sampleSize: "diagram" }, { sizing: { w: "hug", h: "hug" } })
}
