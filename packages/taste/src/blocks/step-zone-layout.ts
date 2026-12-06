import { type Child, type LayoutFrame, type Place, noPadding } from "../block-tree.js"
import type { Kit } from "../parts/define-part.js"
import { labelled, type CardText } from "./card-labels.js"
import {
  checkLinks,
  keysFor,
  layersOf,
  ranksOf,
  zonesOf,
  type KeyFor,
  type LayerLimits,
  type Refuse,
  type Zone,
  type Zoned,
  type ZoneLink,
  type ZonePart,
} from "./zone-layout.js"
import { cardHeightOf, cardsFor } from "./zone-node-cards.js"
import { zoneLinks, type Channel, type Gutter, type LaneAnchor, type LinkLook } from "./zone-links.js"
const hugging = { w: "hug", h: "hug" } as const

type Spacing = { readonly card: number; readonly gap: number }
type Spot = { readonly x: number; readonly y: number }
type RouteLook = {
  readonly spacing: Spacing
  readonly local: ReadonlyMap<string, readonly Child[]>
  readonly link: (link: ZoneLink) => LinkLook
}
type Row = {
  readonly children: readonly Child[]
  readonly width: number
  readonly gutters: ReadonlyMap<number, Gutter>
  readonly spots: ReadonlyMap<string, Spot>
}
type Member = {
  readonly low: number
  readonly high: number
  readonly width: number
  readonly node: Child
  readonly row?: Row
  readonly offset?: Spot
}

const box = (w: number, h = 0) => ({ x: 0, y: 0, w, h, rotation: 0, flipH: false, flipV: false })
const fixedWidth = (width: number): Place => ({ box: box(width), sizing: { w: "fixed", h: "hug" } })

function zonedSystem(
  { within, ranks }: Zoned,
  zones: readonly Zone[],
  layers: readonly string[],
  cardsIn: (layer: string) => readonly Child[],
  keyFor: KeyFor,
  { card, gap }: Spacing,
  kit: Kit,
): Row {
  const iconOf = new Map(zones.map(({ name, icon }) => [name.trim(), icon.trim()]))
  const depthOf = (layer: string): number => {
    let depth = 1
    for (let at = within.get(layer) ?? ""; at !== ""; at = within.get(at) ?? "") depth += 1
    return depth
  }
  const deepest = Math.max(...layers.map(depthOf))
  const inset = kit.number("{part.boundary.zone.inset}")
  const zoneInset = kit.number("{sizing.stepRoute.zoneInset}")
  const inside = zoneInset - inset
  const iconWidth = kit.number("{part.boundary.zone.icon}") + kit.number("{part.boundary.zone.iconGap}")
  const heading = kit.number("{part.boundary.zone.icon}") + kit.number("{part.boundary.zone.gap}")
  const headingHeight = (key: string) =>
    Math.max(kit.number("{part.boundary.zone.icon}"), kit.labelSize(key, "label").h) +
    kit.number("{part.boundary.zone.gap}")
  const laid = (name: string, mode: "row" | "column", children: readonly Child[], lower = 0): Child => ({
    type: "frame",
    name,
    props: {
      sizing: hugging,
      layout:
        mode === "row"
          ? {
              mode,
              gap,
              padding: { t: inside, r: inside, b: inside, l: inside },
              align: "top-left",
            }
          : {
              mode,
              gap: "{space.100}",
              padding: { ...noPadding, t: lower },
              align: "center-center",
            },
    },
    children,
  })
  const held = (zone: string): Row => {
    const members: Member[] = []
    layers.forEach((layer, rank) => {
      if (zone === "" ? within.has(layer) : layer !== zone) return
      const key = keyFor(layer)
      const lower =
        (deepest - depthOf(layer)) * (heading + zoneInset) + (zone === "" && zones.length > 0 ? zoneInset : 0)
      const width = zone === "" ? Math.max(card, Math.ceil(kit.labelSize(key, "label").w)) : card
      const column = laid(`${key} cards`, "column", cardsIn(layer), zone === "" ? 0 : lower)
      const node =
        zone === ""
          ? laid(
              `${key} column`,
              "column",
              [kit.part("boundary", { name: key, outline: "titled" }, { ...fixedWidth(width), children: [column] })],
              lower,
            )
          : column
      members.push({
        low: rank,
        high: rank,
        width,
        node,
        offset: { x: 0, y: lower + (zone === "" ? headingHeight(key) : 0) },
      })
    })
    for (const [name, outer] of within) {
      if (outer !== zone) continue
      const key = keyFor(name)
      const icon = iconOf.get(name) ?? ""
      const row = held(name)
      const headingWidth = Math.ceil(kit.labelSize(key, "label").w) + (icon === "" ? 0 : iconWidth)
      const width = 2 * zoneInset + Math.max(row.width, headingWidth)
      const heldRanks = ranks(name)
      const node = kit.part(
        "boundary",
        { name: key, outline: "zone", icon },
        {
          ...fixedWidth(width),
          children: [laid(`${key} holds`, "row", row.children)],
        },
      )
      members.push({
        low: heldRanks[0]!,
        high: heldRanks.at(-1)!,
        width,
        node,
        row,
        offset: { x: zoneInset, y: zoneInset + headingHeight(key) },
      })
    }
    const ordered = members.toSorted((one, two) => one.low - two.low)
    const gutters = new Map<number, Gutter>()
    const spots = new Map<string, Spot>()
    let width = 0
    ordered.forEach((member, index) => {
      for (const [rank, { left, right }] of member.row?.gutters ?? []) {
        const offset = width + zoneInset
        gutters.set(rank, { left: offset + left, right: offset + right })
      }
      if (member.offset !== undefined) {
        const { x, y } = member.offset
        const inside = member.row?.spots ?? [[layers[member.low]!, { x: 0, y: 0 }]]
        for (const [layer, at] of inside) spots.set(layer, { x: width + x + at.x, y: y + at.y })
      }
      width += member.width
      if (index === ordered.length - 1) return
      gutters.set(member.high, { left: width, right: width + gap })
      width += gap
    })
    return { children: ordered.map(({ node }) => node), width, gutters, spots }
  }
  return held("")
}

export function stepZoneLayout(
  {
    parts,
    zones,
    links,
    limits,
    routeLook,
    cards = "bracketed",
    refuse,
  }: {
    readonly parts: readonly ZonePart[]
    readonly zones: readonly Zone[]
    readonly links: readonly ZoneLink[]
    readonly limits: LayerLimits
    readonly routeLook: RouteLook
    readonly cards?: CardText
    readonly refuse: Refuse
  },
  kit: Kit,
): {
  readonly child: LayoutFrame
  readonly lanes: ReadonlyMap<string, readonly Channel[]>
  readonly anchors: ReadonlyMap<string, LaneAnchor>
  readonly width: number
} {
  const layers = layersOf(parts, limits, refuse)
  const rankOf = ranksOf(parts, layers)
  const topology = links.map(({ from, to, over }) => ({ from, to, over }))
  checkLinks(topology, rankOf, { zoned: true, neighboursOnly: true, refuse, replies: true })
  const zoned = zonesOf(
    zones,
    layers,
    parts.map(({ name }) => name.trim()),
    refuse,
  )
  const keyFor = keysFor(parts, layers, zones)
  const { card, gap } = routeLook.spacing
  const spaced = { card: Math.floor(card), gap: Math.floor(gap) }
  const height = cardHeightOf(parts, spaced.card, kit, true, cards)
  const place: Place = { box: box(spaced.card, height), sizing: { w: "fixed", h: "fixed" } }
  const cardsIn = cardsFor(parts, [], keyFor, place, kit, cards, spaced.card)
  const iconRoom = kit.number("{part.node.icon}") + kit.number("{part.node.icon.gap}")
  const heightOf = (part: ZonePart) => {
    const own = cardHeightOf([part], spaced.card, kit, true, cards)
    if (labelled(cards)) return own
    return part.icon?.trim() ? height : own - iconRoom
  }
  const partsByKey = new Map(parts.map((part) => [keyFor(part.name), part]))
  const columns = (layer: string) =>
    cardsIn(layer).flatMap<Child>((card) => {
      const h = heightOf(partsByKey.get(card.name)!)
      return [
        {
          ...card,
          props: { ...card.props, box: box(spaced.card, h), sizing: { w: "fixed", h: "fixed", minH: h } },
        },
        ...(routeLook.local.get(card.name) ?? []),
      ]
    })
  const held = zonedSystem(zoned, zones, layers, columns, keyFor, spaced, kit)
  const routeGap = kit.number("{space.100}")
  const portY = (name: string, rank: number, along: number) => {
    const layer = layers[rank]!
    const column = parts.filter((part) => part.layer.trim() === layer)
    const before = column.slice(
      0,
      column.findIndex((part) => part.name === name),
    )
    const earlierHeight = before.reduce((sum, part) => {
      const marks = routeLook.local.get(keyFor(part.name)) ?? []
      return (
        sum +
        heightOf(part) +
        routeGap +
        marks.reduce((space, mark) => {
          const box = mark.props?.box
          return space + (typeof box === "object" && typeof box.h === "number" ? box.h + routeGap : 0)
        }, 0)
      )
    }, 0)
    const part = column[before.length]!
    return held.spots.get(layer)!.y + earlierHeight + heightOf(part) * along
  }
  const { lines, lanes, anchors, top } = zoneLinks(
    { links, rankOf, gutters: held.gutters, keyFor, fixed: true, lookFor: routeLook.link, portY },
    kit,
  )
  const child: LayoutFrame = {
    type: "frame",
    name: "System",
    props: {
      ...fixedWidth(held.width),
      layout: {
        mode: "row",
        gap: spaced.gap,
        padding: { ...noPadding, t: top },
        align: "top-left",
      },
    },
    children: [...held.children, ...lines],
  }
  return { child, lanes, anchors, width: held.width }
}
