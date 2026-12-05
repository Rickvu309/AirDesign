import type { Geometry } from "@airdesign/doom"
import { type Item, keysOf } from "../block-props.js"
import { type Child, drawBlock, type LayoutFrame, type Place } from "../block-tree.js"
import { arrow } from "../parts/arrow.js"
import type { Kit } from "../parts/define-part.js"
import { lineLayer } from "../parts/line-layer.js"

export type ZonePart = Item<"name" | "layer" | "type" | "technology" | "does", "icon">
export type ZoneLink = Item<"from" | "to" | "over", "says">
type Zone = Item<"name" | "icon", "within">

type Refuse = (field: string, note: string) => never
type LayerLimits = { readonly most: number; readonly across: number }
type KeyFor = (name: string) => string
type Channel = NonNullable<Extract<Geometry, { kind: "line" }>["channels"]>[number]

const flat = { t: 0, r: 0, b: 0, l: 0 } as const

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
    refuse,
  }: { readonly zoned: boolean; readonly neighboursOnly: boolean; readonly refuse: Refuse },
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
    if (start === end || (neighboursOnly && Math.abs(start - end) !== 1))
      refuse("links", `${from} to ${to} must join neighbouring layers: move a part to the layer next to the other`)
    if (zoned && says.trim() !== "")
      refuse(
        "links",
        `with zones a link shows only how it travels: leave says out of ${from} to ${to}, and name the protocol in over`,
      )
    if (!zoned && says.trim().split(/\s+/).length < 2)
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

export function cardHeightOf(parts: readonly ZonePart[], cardWidth: number, kit: Kit): number {
  const inset = kit.number("{part.node.inset.detail}")
  const tallest = Math.max(
    ...parts.map(
      ({ name, type, technology, does }) =>
        kit.labelSize(
          [`**${name.trim()}**`, `[${type}: ${technology}]`, does].join("\n"),
          "caption",
          cardWidth - 2 * inset,
        ).h,
    ),
  )
  return tallest + 2 * inset + kit.number("{part.node.icon}") + kit.number("{part.node.icon.gap}")
}

export function cardsFor(parts: readonly ZonePart[], path: readonly string[], keyFor: KeyFor, place: Place, kit: Kit) {
  return (layer: string) =>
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
          place,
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

function spread(
  { within }: Zoned,
  layers: readonly string[],
  growth: number,
  kit: Kit,
): { readonly card: number; readonly gap: number } {
  const card = kit.number("{sizing.serviceCard.w}")
  const gap = kit.number("{space.1600}")
  const inset = kit.number("{part.boundary.zone.inset}")
  const heading = kit.number("{part.boundary.zone.icon}") + kit.number("{part.boundary.zone.iconGap}")
  const named = (name: string) => kit.labelSize(name, "label").w
  const row = (widths: readonly number[], apart: number) =>
    widths.reduce((sum, each) => sum + each, 0) + apart * (widths.length - 1)
  const widthOf = (zone: string, scale: number): number =>
    row(
      [
        ...layers.flatMap((layer) =>
          zone === ""
            ? within.has(layer)
              ? []
              : [Math.max(card * scale, named(layer))]
            : layer === zone
              ? [card * scale]
              : [],
        ),
        ...[...within].flatMap(([name, outer]) =>
          outer === zone ? [2 * inset + Math.max(heading + named(name), widthOf(name, scale))] : [],
        ),
      ],
      gap * scale,
    )
  const room = kit.number("{layout.region.body.w}")
  let [low, high] = [1, growth]
  if (widthOf("", high) <= room) low = high
  while ((high - low) * card > 1) {
    const middle = (low + high) / 2
    if (widthOf("", middle) <= room) low = middle
    else high = middle
  }
  return { card: Math.floor(card * low), gap: Math.floor(gap * low) }
}

type Gutter = { readonly left: number; readonly right: number }
type Row = {
  readonly children: readonly Child[]
  readonly width: number
  readonly gutters: ReadonlyMap<number, Gutter>
}
type Member = {
  readonly low: number
  readonly high: number
  readonly width: number
  readonly node: Child
  readonly row?: Row
}

const box = (w: number, h = 0) => ({ x: 0, y: 0, w, h, rotation: 0, flipH: false, flipV: false })
const fixedWidth = (width: number): Place => ({ box: box(width), sizing: { w: "fixed", h: "hug" } })

function zonedSystem(
  { within, ranks }: Zoned,
  zones: readonly Zone[],
  layers: readonly string[],
  cardsIn: (layer: string) => readonly Child[],
  keyFor: KeyFor,
  { card, gap }: ReturnType<typeof spread>,
  fixed: boolean,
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
  const iconWidth = kit.number("{part.boundary.zone.icon}") + kit.number("{part.boundary.zone.iconGap}")
  const heading = kit.number("{part.boundary.zone.icon}") + kit.number("{part.boundary.zone.gap}")
  const laid = (name: string, mode: "row" | "column", children: readonly Child[], lower = 0): Child => ({
    type: "frame",
    name,
    props: {
      sizing: hugging,
      layout:
        mode === "row"
          ? { mode, gap, padding: flat, align: "center-left" }
          : { mode, gap: "{gap.group}", padding: { ...flat, t: lower }, align: "center-center" },
    },
    children,
  })
  const held = (zone: string): Row => {
    const members: Member[] = []
    layers.forEach((layer, rank) => {
      if (zone === "" ? within.has(layer) : layer !== zone) return
      const key = keyFor(layer)
      const lower = (deepest - depthOf(layer)) * heading
      const width = fixed && zone === "" ? Math.max(card, Math.ceil(kit.labelSize(key, "label").w)) : card
      const column = laid(`${key} cards`, "column", cardsIn(layer), zone === "" ? 0 : lower)
      const node =
        zone === ""
          ? laid(
              `${key} column`,
              "column",
              [
                kit.part(
                  "boundary",
                  { name: key, outline: "titled" },
                  { ...(fixed ? fixedWidth(width) : {}), children: [column] },
                ),
              ],
              lower,
            )
          : column
      members.push({ low: rank, high: rank, width, node })
    })
    for (const [name, outer] of within) {
      if (outer !== zone) continue
      const key = keyFor(name)
      const icon = iconOf.get(name) ?? ""
      const row = held(name)
      const headingWidth = fixed ? Math.ceil(kit.labelSize(key, "label").w) + (icon === "" ? 0 : iconWidth) : 0
      const width = 2 * inset + Math.max(row.width, headingWidth)
      const heldRanks = ranks(name)
      const node = kit.part(
        "boundary",
        { name: key, outline: "zone", icon },
        { ...(fixed ? fixedWidth(width) : {}), children: [laid(`${key} holds`, "row", row.children)] },
      )
      members.push({ low: heldRanks[0]!, high: heldRanks.at(-1)!, width, node, row })
    }
    const ordered = members.toSorted((one, two) => one.low - two.low)
    const gutters = new Map<number, Gutter>()
    let width = 0
    ordered.forEach((member, index) => {
      for (const [rank, { left, right }] of member.row?.gutters ?? []) {
        const offset = width + inset
        gutters.set(rank, { left: offset + left, right: offset + right })
      }
      width += member.width
      if (index === ordered.length - 1) return
      gutters.set(member.high, { left: width, right: width + gap })
      width += gap
    })
    return { children: ordered.map(({ node }) => node), width, gutters }
  }
  return held("")
}

function gutterLanes(
  ranks: readonly (readonly [number, number])[],
  gutters: ReadonlyMap<number, Gutter>,
  step: number,
) {
  const taken = new Map<number, number[]>()
  const each = ranks.map(([from, to], index) => {
    const first = from < to ? from : from - 1
    const last = from < to ? to - 1 : to
    const ends = first === last ? [first] : [first, last]
    for (const gutter of ends) {
      const users = taken.get(gutter) ?? []
      users.push(index)
      taken.set(gutter, users)
    }
    return ends
  })
  let rows = 0
  const channels = each.map((ends, index): readonly Channel[] => {
    const lane = (rank: number): Channel => {
      const { left, right } = gutters.get(rank)!
      const users = taken.get(rank)!
      return { axis: "x", at: left + ((right - left) * (users.indexOf(index) + 1)) / (users.length + 1) }
    }
    const [first, last] = ends
    if (last === undefined) return [lane(first!)]
    rows += 1
    return [lane(first!), { axis: "y", at: step * rows }, lane(last)]
  })
  return { channels, top: rows === 0 ? 0 : step * (rows + 1) }
}

function laneArrow(props: Omit<Parameters<typeof lineLayer>[0], "emphasis">, channels: readonly Channel[]): Child {
  const shape = lineLayer({ ...props, emphasis: "default" }, arrow.settings)
  const geometry = shape.props?.geometry
  if (typeof geometry !== "object" || geometry.kind !== "line") throw new Error("A zone link needs line geometry")
  return drawBlock({ ...shape, props: { ...shape.props, geometry: { ...geometry, channels } } })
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
  checkLinks(links, rankOf, { zoned: true, neighboursOnly, refuse })
  checkPath(path, links, refuse)
  const zoned = zonesOf(
    zones,
    layers,
    parts.map(({ name }) => name.trim()),
    refuse,
  )
  const keyFor = keysFor(parts, layers, zones)
  const spaced = spread(zoned, layers, growth, kit)
  const height = cardHeightOf(parts, spaced.card, kit)
  const fixed = routing === "lanes"
  const place: Place = {
    box: box(spaced.card, fixed ? height : 0),
    sizing: fixed ? { w: "fixed", h: "fixed" } : { w: "fixed", h: "hug", minH: height },
  }
  const held = zonedSystem(zoned, zones, layers, cardsFor(parts, path, keyFor, place, kit), keyFor, spaced, fixed, kit)
  const ranks = links.map(({ from, to }) => [rankOf.get(from)!, rankOf.get(to)!] as const)
  const routed = fixed ? gutterLanes(ranks, held.gutters, kit.number("{space.100}")) : undefined
  const lanes = new Map<string, readonly Channel[]>()
  const lines = links.map(({ from, to, over }, index) => {
    const name = `${keyFor(from)} to ${keyFor(to)}`
    const [start, end] = ranks[index]!
    const direction = start < end ? "right" : "left"
    const props = { name, from: keyFor(from), to: keyFor(to), label: over.trim(), direction } satisfies Omit<
      Parameters<typeof lineLayer>[0],
      "emphasis"
    >
    const channels = routed?.channels[index]
    if (channels === undefined) return kit.part("arrow", props)
    lanes.set(name, channels)
    return laneArrow(props, channels)
  })
  return {
    child: {
      type: "frame",
      name: "System",
      props: {
        ...(fixed ? fixedWidth(held.width) : { sizing: { w: "fill", h: "hug" } }),
        layout: {
          mode: "row",
          gap: spaced.gap,
          padding: { ...flat, t: routed?.top ?? 0 },
          align: fixed ? "center-left" : "center-center",
        },
      },
      children: [...held.children, ...lines],
    },
    lanes,
  }
}
