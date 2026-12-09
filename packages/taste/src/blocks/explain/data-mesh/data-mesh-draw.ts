import { type Child, drawBlock, type LayoutFrame, type Place } from "../../../tree/index.js"
import type { MeshElement } from "./sample.js"
import type { Kit } from "../../../parts/index.js"
import type { LegendEntry } from "../../../parts/index.js"
import {
  besideHeight,
  cardRoom,
  iconBeside,
  labelledCaption,
  labelledWords,
  marked,
} from "../../../families/labels/index.js"
import type { Domain } from "./data-mesh-model.js"
import { rowBox, rowPlace } from "../../../families/services/index.js"
import { laneArrow } from "../../../families/zones/index.js"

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
    | "slack"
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

const iconSide = (kit: Kit, props: Readonly<Record<string, string>>) =>
  marked(props.icon)
    ? { icon: kit.number("{part.node.icon}"), gap: kit.number("{part.node.icon.gap}") }
    : { icon: 0, gap: 0 }

const kindOf = (props: Readonly<Record<string, string>>) => ({
  name: props.text!,
  type: props.type!,
  technology: props.technology!,
  does: props.does!,
  icon: props.icon,
})

const plain = (props: Readonly<Record<string, string>>) =>
  props.type === "" && props.technology === "" && props.does === ""

export function cardProps(part: MeshElement): Readonly<Record<string, string>> {
  return {
    text: part.name.trim(),
    type: part.type.trim(),
    technology: part.technology.trim(),
    does: part.does.trim(),
    icon: (part.icon ?? "").trim(),
  }
}

export const productProps = (domain: Domain) => ({
  text: domain.product.name.trim(),
  type: "",
  technology: "",
  does: lines(`Owner: ${domain.owner}`, domain.product.does),
  icon: (domain.product.icon ?? "").trim(),
})
export const portProps = (domain: Domain) => ({
  text: `Port: ${domain.port}`,
  type: "",
  technology: "",
  does: "",
  icon: "",
})
export const portName = (domain: Domain) => `${domain.product.name.trim()} port`

export function wordRoom(kit: Kit, parts: readonly MeshElement[], sizes: Sizes) {
  return Math.max(
    ...parts.map((part) => {
      const props = cardProps(part)
      const side = iconSide(kit, props)
      const words = labelledCaption(kindOf(props))
        .split("\n")
        .flatMap((line, at) => {
          const bold = line.startsWith("**")
          return line
            .replaceAll("**", "")
            .split(at === 0 ? /,? /u : " ")
            .map((word) => (bold ? `**${word}**` : word))
        })
      const widest = Math.max(...words.map((word) => kit.labelSize(word, "caption").w))
      return Math.ceil(sizes.slack * widest) + side.icon + side.gap + 2 * sizes.textInset + sizes.textInset
    }),
  )
}

export function heightOf(props: Readonly<Record<string, string>>, width: number, kit: Kit, sizes: Sizes) {
  if (plain(props))
    return Math.ceil(kit.labelSize(props.text!, "caption", width - 2 * sizes.textInset).h + 2 * sizes.textInset)
  const side = iconSide(kit, props)
  const room = { ...cardRoom(kit, width, side.icon + side.gap, sizes.textInset), slack: 0 }
  return Math.ceil(besideHeight(labelledCaption(kindOf(props), room), width, { inset: sizes.textInset, ...side }, kit))
}

export const card = (name: string, props: Readonly<Record<string, string>>, box: Box): Card => ({ name, props, ...box })

function fixedText(node: ReturnType<Kit["part"]>): Child {
  const words = node.props?.text
  return typeof words !== "object"
    ? node
    : drawBlock({ type: node.type, name: node.name, props: { ...node.props, text: { ...words, resize: "fixed" } } })
}

function cardNode(
  kit: Kit,
  name: string,
  props: Readonly<Record<string, string>>,
  w: number,
  place: Place,
  tone: object,
): Child {
  const side = iconSide(kit, props)
  const words = plain(props)
    ? { text: props.text!, type: "", technology: "", does: "" }
    : {
        text: props.text!,
        ...labelledWords(kindOf(props), {
          ...cardRoom(kit, w, side.icon + side.gap, kit.number("{part.node.inset.detail}")),
          slack: 0,
        }),
      }
  const node = fixedText(
    kit.part(
      "node",
      {
        name,
        ...words,
        size: "detail",
        align: plain(props) ? "center" : "left",
        icon: (props.icon ?? "").trim(),
        ...tone,
      },
      place,
    ),
  )
  return marked(props.icon) ? iconBeside(node) : node
}

function drawCard(kit: Kit, { name, props, x, y, w, h }: Card, origin: { x: number; y: number }): Child {
  const port = name.endsWith(" port") && props.text!.startsWith("Port: ")
  return cardNode(
    kit,
    name,
    props,
    w,
    rowPlace(w, h, x - origin.x, y - origin.y),
    port ? { tone: "light", weight: "regular" } : {},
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
    const props = cardProps(part)
    const side = iconSide(kit, props)
    const most = Math.floor((width - titleW - 2 * (inset + inset)) / parts.length) - sizes.between
    const words =
      Math.ceil(kit.labelSize(labelledCaption(kindOf(props)), "caption").w) +
      side.icon +
      side.gap +
      2 * sizes.textInset +
      sizes.textInset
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
        cardNode(kit, part.name.trim(), props, w, { box: rowBox(w, cardH), sizing: { w: "fixed", h: "fixed" } }, {}),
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
