import { type Item, keysOf } from "../block-props.js"
import { type Child, type LayoutFrame, type Place } from "../block-tree.js"
import type { Kit } from "../parts/define-part.js"
import { bandsOf, bandFrames, columnOrder, stackRows, type StackRows, verticalLinks } from "./zone-bands.js"
import { type Channel, connect, type Gutter, linkRoom, zoneArrows, type ZoneLink } from "./zone-links.js"

export type ZonePart = Item<"name" | "layer" | "type" | "technology" | "does", "icon" | "zone">
export type Zone = Item<"name" | "icon", "within">

export type Refuse = (field: string, note: string) => never
type LayerLimits = { readonly most: number; readonly across: number }
type KeyFor = (name: string) => string

const flat = { t: 0, r: 0, b: 0, l: 0 }

const twice = (list: readonly string[]) => list.find((each, at) => list.indexOf(each) !== at)

export function layersOf(
  elements: readonly ZonePart[],
  { most, across }: LayerLimits,
  refuse: Refuse,
): readonly string[] {
  const named = elements.map(({ name }) => name.trim())
  if (named.includes("")) refuse("elements", "name every part")
  const repeated = twice(named)
  if (repeated !== undefined) refuse("elements", `two parts are named "${repeated}"; give each its own name`)
  const layers = [...new Set(elements.map(({ layer }) => layer.trim()))]
  if (layers.includes("")) refuse("elements", "put every part in a layer")
  if (layers.length < 2 || layers.length > most)
    refuse("elements", `a system takes 2 to ${String(most)} layers, not ${String(layers.length)}`)
  const crowded = layers.find((layer) => elements.filter((each) => each.layer.trim() === layer).length > across)
  if (crowded !== undefined)
    refuse("elements", `${crowded} holds more than ${String(across)} parts: merge parts, or split the system`)
  const clash = named.find((name) => layers.includes(name))
  if (clash !== undefined) refuse("elements", `"${clash}" names a part and a layer; name the part apart from its layer`)
  return layers
}

export function checkLinks(
  links: readonly ZoneLink[],
  rankOf: ReadonlyMap<string, number>,
  {
    zoned,
    neighboursOnly,
    next,
    refuse,
  }: {
    readonly zoned: boolean
    readonly neighboursOnly: boolean
    readonly next?: ReadonlyMap<string, string>
    readonly refuse: Refuse
  },
): void {
  const joined = links.map(({ from, to }) => `${from} to ${to}`)
  const repeated = twice(joined)
  if (repeated !== undefined) refuse("links", `${repeated} is linked twice: say both in one label`)
  const both = links.find(({ from, to }) => joined.includes(`${to} to ${from}`))
  if (both !== undefined)
    refuse(
      "links",
      `${both.from} and ${both.to} link both ways: keep the link from the part that calls, and say the reply in its label, such as "Charges cards, gets receipts"`,
    )
  for (const { from, to, says = "", over } of links) {
    const start = rankOf.get(from) ?? refuse("links", `${from} is no part: add it to elements, or fix its spelling`)
    const end = rankOf.get(to) ?? refuse("links", `${to} is no part: add it to elements, or fix its spelling`)
    const beside = start === end ? next?.get(from) === to || next?.get(to) === from : Math.abs(start - end) === 1
    if (!beside && (start === end || neighboursOnly))
      refuse("links", `${from} to ${to} must join neighbouring layers: move a part to the layer next to the other`)
    if ((!zoned || says.trim() !== "") && says.trim().split(/\s+/).length < 2)
      refuse("links", `${from} to ${to}: say what the link does in two words or more, such as "Places orders"`)
    if (over.trim() === "") refuse("links", `${from} to ${to}: name how it travels, such as HTTPS, SQL or events`)
  }
}

export function checkPath(path: readonly string[], links: readonly ZoneLink[], refuse: Refuse): void {
  const steps = path.slice(1).map((name, at) => `${path[at]!} to ${name}`)
  const linked = new Set(links.map(({ from, to }) => `${from} to ${to}`))
  const missing = steps.find((step) => !linked.has(step))
  if (missing !== undefined)
    refuse("path", `the path takes ${missing}, which no link joins: add the link, or fix the path`)
}

export function ranksOf(parts: readonly ZonePart[], layers: readonly string[]): ReadonlyMap<string, number> {
  return new Map(parts.map(({ name, layer }) => [name, layers.indexOf(layer.trim())]))
}

export function keysFor(parts: readonly ZonePart[], layers: readonly string[], zones: readonly Zone[] = []): KeyFor {
  const zoneNames = zones.map(({ name }) => name.trim()).filter((name) => !layers.includes(name))
  const named = [...layers, ...parts.map(({ name }) => name.trim()), ...zoneNames]
  const keyed = keysOf(named, (at) => `Part ${String(at + 1)}`, ["System", "Key"])
  const keys = new Map(named.map((name, at) => [name, keyed[at]!]))
  return (name) => keys.get(name.trim())!
}

export function cardHeightOf(parts: readonly ZonePart[], cardWidth: number, kit: Kit, reserveIcon = true): number {
  const inset = kit.number("{part.node.inset.detail}")
  const iconSize = kit.number("{part.node.icon}")
  const iconGap = kit.number("{part.node.icon.gap}")
  return Math.max(
    ...parts.map(({ name, type, technology, does, icon = "" }) => {
      const words = kit.labelSize(
        [`**${name.trim()}**`, `[${type}: ${technology}]`, does].join("\n"),
        "caption",
        cardWidth - 2 * inset,
      )
      const padded = words.h + 2 * inset
      return reserveIcon || icon.trim() !== "" ? padded + iconSize + iconGap : padded
    }),
  )
}

export function cardsFor(
  parts: readonly ZonePart[],
  path: readonly string[],
  keyFor: KeyFor,
  place: Place | ((name: string, offset: number) => Place),
  kit: Kit,
) {
  return (layer: string, offset = 0) =>
    parts
      .filter((each) => each.layer.trim() === layer)
      .map(({ name, type, technology, does, icon = "" }) =>
        kit.part(
          "node",
          {
            name: keyFor(name),
            text: name,
            type,
            technology,
            does,
            size: "detail",
            align: "center",
            emphasis: path.includes(name) ? "emphasised" : "default",
            icon: icon.trim(),
          },
          typeof place === "function" ? place(name, offset) : place,
        ),
      )
}

type Zoned = { readonly within: ReadonlyMap<string, string>; readonly ranks: (zone: string) => readonly number[] }

function zonesOf(zones: readonly Zone[], layers: readonly string[], parts: readonly string[], refuse: Refuse): Zoned {
  const named = zones.map(({ name }) => name.trim())
  if (named.includes("")) refuse("zones", "name every zone")
  const repeated = twice(named)
  if (repeated !== undefined) refuse("zones", `two zones are named "${repeated}"; give each its own name`)
  const clash = named.find((name) => parts.includes(name))
  if (clash !== undefined) refuse("zones", `"${clash}" names a part and a zone; name the zone apart from its parts`)
  const within = new Map(zones.map(({ name, within = "" }) => [name.trim(), within.trim()]))
  for (const [name, outer] of within) {
    if (outer !== "" && !within.has(outer))
      refuse("zones", `${name} sits within ${outer}, which is no zone: add it to zones, or fix its spelling`)
    const seen = new Set([name])
    for (let at = outer; at !== ""; at = within.get(at)!) {
      if (seen.has(at)) refuse("zones", `${name} sits within itself: leave within empty on the outermost zone`)
      seen.add(at)
    }
  }
  const ranks = (zone: string): readonly number[] =>
    [
      ...(layers.includes(zone) ? [layers.indexOf(zone)] : []),
      ...named.filter((each) => within.get(each) === zone).flatMap(ranks),
    ].toSorted((one, two) => one - two)
  for (const zone of named) {
    const held = ranks(zone)
    if (held.length === 0)
      refuse("zones", `${zone} holds no layer: name a layer after it, or set another zone's within to "${zone}"`)
    const missing = layers.findIndex((_, rank) => rank > held[0]! && rank < held.at(-1)! && !held.includes(rank))
    if (missing !== -1)
      refuse(
        "zones",
        `${zone} holds ${layers[held[0]!]!} and ${layers[held.at(-1)!]!} but not ${layers[missing]!}, which runs between them: place ${layers[missing]!} in ${zone} too, or list the parts so each zone's layers come together`,
      )
  }
  return { within, ranks }
}

const hugging = { w: "hug", h: "hug" } as const

type Member =
  | { readonly kind: "layer"; readonly name: string; readonly low: number; readonly high: number }
  | {
      readonly kind: "zone"
      readonly name: string
      readonly icon: string
      readonly low: number
      readonly high: number
      readonly children: readonly Member[]
    }
type Sized = { readonly member: Member; readonly width: number; readonly inner: Row }
type Row = {
  readonly members: readonly Sized[]
  readonly gaps: readonly number[]
  readonly width: number
}

const box = (w: number, h = 0) => ({ x: 0, y: 0, w, h, rotation: 0, flipH: false, flipV: false })
const fixedWidth = (width: number): Place => ({ box: box(width), sizing: { w: "fixed", h: "hug" } })

function membersOf({ within, ranks }: Zoned, zones: readonly Zone[], layers: readonly string[]): readonly Member[] {
  const held = (owner: string): readonly Member[] => {
    const members: Member[] = layers.flatMap((name, rank) =>
      (owner === "" ? !within.has(name) : name === owner) ? [{ kind: "layer", name, low: rank, high: rank }] : [],
    )
    for (const { name: rawName, icon } of zones) {
      const name = rawName.trim()
      if (within.get(name) !== owner) continue
      const heldRanks = ranks(name)
      members.push({
        kind: "zone",
        name,
        icon: icon.trim(),
        low: heldRanks[0]!,
        high: heldRanks.at(-1)!,
        children: held(name),
      })
    }
    return members.toSorted((one, two) => one.low - two.low)
  }
  return held("")
}

function roomFor(
  members: readonly Member[],
  labels: ReadonlyMap<number, number>,
  growth: number,
  keyFor: KeyFor,
  kit: Kit,
  bands: boolean,
) {
  const minimumCard = kit.number("{sizing.serviceCard.w}")
  const minimumGap = kit.number(bands ? "{space.600}" : "{space.1600}")
  const inset = kit.number("{part.boundary.zone.inset}")
  const icon = kit.number("{part.boundary.zone.icon}") + kit.number("{part.boundary.zone.iconGap}")
  const heading = (name: string) => Math.ceil(kit.labelSize(keyFor(name), "label").w)
  const size = (scale: number) => {
    const card = Math.floor(minimumCard * scale)
    const lay = (members: readonly Member[], outer: boolean): Row => {
      const sized = members.map((member): Sized => {
        if (member.kind === "layer") {
          const width = outer ? Math.max(card, heading(member.name)) : card
          return { member, width, inner: { members: [], gaps: [], width: card } }
        }
        const inner = lay(member.children, false)
        const named = heading(member.name) + (member.icon === "" ? 0 : icon)
        return { member, width: 2 * inset + Math.max(inner.width, named), inner }
      })
      const zoneWidth = Math.max(0, ...sized.flatMap(({ member, width }) => (member.kind === "zone" ? [width] : [])))
      const even = sized.map((entry) => (entry.member.kind === "zone" ? { ...entry, width: zoneWidth } : entry))
      const gaps = even.slice(0, -1).map(({ member }) => Math.max(minimumGap, labels.get(member.high) ?? 0))
      return { members: even, gaps, width: [...even.map(({ width }) => width), ...gaps].reduce((a, b) => a + b, 0) }
    }
    return { card, row: lay(members, true) }
  }
  const room = kit.number("{layout.region.body.w}") - (bands ? inset : 0)
  const compact = kit.number(bands ? "{space.600}" : "{space.200}") / minimumCard
  let low = size(1).row.width <= room ? 1 : 1 - compact
  let high = growth
  if (size(high).row.width <= room) return size(high)
  while ((high - low) * minimumCard > 1) {
    const middle = (low + high) / 2
    if (size(middle).row.width <= room) low = middle
    else high = middle
  }
  return size(low)
}

function zonedSystem(
  row: Row,
  cardsIn: (layer: string, offset?: number) => readonly Child[],
  keyFor: KeyFor,
  top: number,
  kit: Kit,
  stacks?: StackRows,
) {
  const inset = kit.number("{part.boundary.zone.inset}")
  const heading = kit.number("{part.boundary.zone.icon}") + kit.number("{part.boundary.zone.gap}")
  const depthOf = ({ members }: Row): number =>
    Math.max(0, ...members.map(({ member, inner }) => (member.kind === "zone" ? 1 + depthOf(inner) : 0)))
  const deepest = depthOf(row)
  const cardTop = Math.max(heading, deepest * (inset + heading))
  const gutters = new Map<number, Gutter>()
  const columns = new Map<number, Gutter>()
  const lay = (name: string, row: Row, depth: number, x: number, padding: typeof flat): LayoutFrame => {
    let left = x + padding.l
    const children = row.members.map(({ member, width, inner }, index) => {
      const key = keyFor(member.name)
      const cell = { row: 0, col: index * 2 }
      const at = left
      const gap = row.gaps[index]
      left += width
      if (gap !== undefined) {
        gutters.set(member.high, { left, right: left + gap })
        left += gap
      }
      if (member.kind === "zone") {
        const tucked = Math.floor((width - inner.width - 2 * inset) / 2)
        return kit.part(
          "boundary",
          { name: key, outline: "zone", icon: member.icon },
          {
            ...fixedWidth(width),
            cell,
            children: [lay(`${key} holds`, inner, depth + 1, at + inset, { ...flat, l: tucked, r: tucked })],
          },
        )
      }
      const cardLeft = at + (width - inner.width) / 2
      columns.set(member.low, { left: cardLeft, right: cardLeft + inner.width })
      const lower = cardTop - depth * (inset + heading) - (depth === 0 ? heading : 0)
      const position =
        stacks === undefined
          ? ({
              ...fixedWidth(inner.width),
              layout: {
                mode: "column",
                gap: "{gap.group}",
                padding: { ...flat, t: depth === 0 ? 0 : lower },
                align: "top-left",
              },
            } satisfies Place)
          : ({
              box: { ...box(inner.width, stacks.height + (depth === 0 ? 0 : lower)) },
              sizing: { w: "fixed", h: "fixed" },
            } satisfies Place)
      const column: LayoutFrame = {
        type: "frame",
        name: `${key} cards`,
        props: {
          ...position,
          ...(depth === 0 ? {} : { cell }),
        },
        children: cardsIn(member.name, depth === 0 ? 0 : lower),
      }
      if (depth > 0) return column
      return {
        type: "frame",
        name: `${key} column`,
        props: {
          ...fixedWidth(width),
          cell,
          layout: { mode: "column", gap: 0, padding: { ...flat, t: lower }, align: "top-left" },
        },
        children: [
          kit.part("boundary", { name: key, outline: "titled" }, { ...fixedWidth(width), children: [column] }),
        ],
      } satisfies LayoutFrame
    })
    return {
      type: "frame",
      name,
      props: {
        sizing: hugging,
        layout: {
          mode: "grid",
          columns: row.members.flatMap(({ width }, index) => {
            const gap = row.gaps[index]
            return gap === undefined ? [{ px: width }] : [{ px: width }, { px: gap }]
          }),
          rows: ["hug"],
          gap: 0,
          padding,
        },
      },
      children,
    }
  }
  const side = stacks?.bands.length ? kit.number("{space.100}") : 0
  return {
    child: lay(side > 0 ? "System columns" : "System", row, 0, 0, { ...flat, t: top, l: side, r: side }),
    gutters,
    columns,
    cardTop: top + cardTop,
  }
}

export function zoneLayout(
  {
    parts,
    zones,
    links,
    path = [],
    limits,
    growth,
    neighboursOnly = false,
    routing = "automatic",
    refuse,
  }: {
    readonly parts: readonly ZonePart[]
    readonly zones: readonly Zone[]
    readonly links: readonly ZoneLink[]
    readonly path?: readonly string[]
    readonly limits: LayerLimits
    readonly growth: number
    readonly neighboursOnly?: boolean
    readonly routing?: "automatic" | "lanes"
    readonly refuse: Refuse
  },
  kit: Kit,
): { readonly child: LayoutFrame; readonly lanes: ReadonlyMap<string, readonly Channel[]> } {
  const layers = layersOf(parts, limits, refuse)
  const rankOf = ranksOf(parts, layers)
  const bands = bandsOf(parts, zones, layers, rankOf, refuse)
  const columnZones = zones.filter(({ name }) => !bands.some((band) => band.name === name.trim()))
  const stacked =
    bands.length > 0 || links.some(({ from, to }) => rankOf.has(from) && rankOf.get(from) === rankOf.get(to))
  const ordered = stacked ? columnOrder(parts, layers, bands) : []
  const next = new Map(
    ordered.flatMap((column) => column.slice(1).map((name, index) => [column[index]!, name] as const)),
  )
  checkLinks(links, rankOf, { zoned: true, neighboursOnly, next, refuse })
  checkPath(path, links, refuse)
  const zoned = zonesOf(
    columnZones,
    layers,
    parts.map(({ name }) => name.trim()),
    refuse,
  )
  for (const { name, within, low, high } of bands) {
    if (
      within !== "" &&
      (!zoned.within.has(within) || !zoned.ranks(within).includes(low) || !zoned.ranks(within).includes(high))
    )
      refuse(
        "zones",
        `${name} sits within ${within}, which must hold all its columns: choose a column zone that covers them, or leave within empty`,
      )
  }
  const keyFor = keysFor(parts, layers, zones)
  const fixed = routing === "lanes"
  const step = kit.number("{space.100}")
  const cables = connect(links, rankOf)
  const across = cables.filter(({ start, end }) => start !== end)
  const vertical = cables.filter(({ start, end }) => start === end)
  const { labels, top } = linkRoom(across, step, kit)
  const roomy =
    bands.length === 0
      ? labels
      : new Map([...labels].map(([rank, width]) => [rank, width + kit.number("{space.600}")] as const))
  const { card, row } = roomFor(membersOf(zoned, columnZones, layers), roomy, growth, keyFor, kit, bands.length > 0)
  const height = cardHeightOf(parts, card, kit, !stacked)
  const stacks = stacked ? stackRows({ parts, bands, ordered, next, vertical, card, height }, kit) : undefined
  const cardsIn = cardsFor(
    parts,
    path,
    keyFor,
    stacks === undefined
      ? { ...fixedWidth(card), sizing: { w: "fixed", h: "hug", minH: height } }
      : (name, offset) => ({
          box: { ...box(card, height), y: offset + stacks.cards.get(name)! },
          sizing: { w: "fixed", h: "fixed" },
          absolute: true,
        }),
    kit,
  )
  const { child, gutters, columns, cardTop } = zonedSystem(row, cardsIn, keyFor, fixed ? top : 0, kit, stacks)
  const { lines, lanes } = zoneArrows(
    {
      cables: across,
      parts,
      layers,
      keyFor,
      fixed,
      gutters,
      columns,
      step,
      stacked: stacks === undefined ? undefined : { rows: stacks.cards, cardHeight: height },
    },
    kit,
  )
  const frames = stacks === undefined ? [] : bandFrames(stacks.bands, columns, cardTop, keyFor, kit)
  const upright = stacks === undefined ? [] : verticalLinks(stacks.links, columns, cardTop, keyFor, kit)
  const drawing: LayoutFrame =
    bands.length === 0
      ? { ...child, children: [...child.children, ...lines, ...upright] }
      : {
          type: "frame",
          name: "System",
          props: { sizing: hugging },
          children: [child, ...frames, ...lines, ...upright],
        }
  return { child: drawing, lanes }
}
