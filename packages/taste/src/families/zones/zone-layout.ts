import { fixedFacts, quote } from "../../tree/index.js"
import { type Item, keysOf } from "../../tree/index.js"
import { type Child, type LayoutFrame, type Place } from "../../tree/index.js"
import type { Kit } from "../../parts/index.js"
import {
  bandFrames,
  bandGutters,
  bandRects,
  bandsOf,
  columnOrder,
  stackRows,
  type StackRows,
  verticalLinks,
  widerRoom,
} from "./zone-bands.js"
import { type Member, roomFor, type Row, type Sides, zoneBottoms } from "./zone-column-room.js"
import type { CardText } from "../labels/index.js"
import { cardHeightOf, cardsFor } from "./zone-node-cards.js"
import { serviceLook } from "./service-card.js"
import { tabbedField } from "./zone-field.js"
import { routeLook } from "./zone-route-look.js"
import { layerClash } from "./layer-clash.js"
import { type Dash, dashedLines, solidZone } from "./zone-dashes.js"
import { posterLayout, type PosterOptions } from "./zone-poster.js"
import { zoneLook } from "./poster-marks.js"
import { checkPath } from "./zone-path.js"
import { type Channel, connect, type Gutter, linkRoom, zoneArrows, type ZoneLink } from "./zone-links.js"
import { checkLinks } from "./zone-check-links.js"
import { longestRoute } from "./zone-route.js"
export { checkLinks } from "./zone-check-links.js"

export type { ZoneLink } from "./zone-links.js"
export type ZoneStep = Item<"from" | "to" | "does">
export type ZonePart = Item<
  "name" | "layer" | "type" | "technology" | "does",
  "icon" | "number" | "zone" | "lane" | "text"
>
export type Zone = Item<"name" | "icon", "within" | "does" | "kind">

export type Refuse = (field: string, note: string) => never
export type LayerLimits = { readonly most: number; readonly across: number }
export type KeyFor = (name: string) => string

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
  if (repeated !== undefined) refuse("elements", `two parts are named ${quote(repeated)}; give each its own name`)
  const layers = [...new Set(elements.map(({ layer }) => layer.trim()))]
  if (layers.includes("")) refuse("elements", "put every part in a layer")
  if (layers.length < 2 || layers.length > most)
    refuse("elements", `a system takes 2 to ${String(most)} layers, not ${String(layers.length)}`)
  const crowded = layers.find((layer) => elements.filter((each) => each.layer.trim() === layer).length > across)
  if (crowded !== undefined)
    refuse("elements", `${crowded} holds more than ${String(across)} parts: merge parts, or split the system`)
  const clash = named.find((name) => layers.includes(name))
  if (clash !== undefined) refuse("elements", layerClash(clash, elements, [...named, ...layers]))
  return layers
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

export type Zoned = {
  readonly within: ReadonlyMap<string, string>
  readonly ranks: (zone: string) => readonly number[]
}

export function zonesOf(
  zones: readonly Zone[],
  layers: readonly string[],
  parts: readonly string[],
  refuse: Refuse,
): Zoned {
  const named = zones.map(({ name }) => name.trim())
  if (named.includes("")) refuse("zones", "name every zone")
  const repeated = twice(named)
  if (repeated !== undefined) refuse("zones", `two zones are named ${quote(repeated)}; give each its own name`)
  const clash = named.find((name) => parts.includes(name))
  if (clash !== undefined)
    refuse("zones", `${quote(clash)} names a part and a zone; name the zone apart from its parts`)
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
      refuse("zones", `${zone} holds no layer: name a layer after it, or set another zone's within to ${quote(zone)}`)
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

function zonedSystem(
  row: Row,
  cardsIn: (layer: string, offset?: number) => readonly Child[],
  keyFor: KeyFor,
  top: number,
  side: Sides,
  kit: Kit,
  grouping: "titled" | "band" | "compact",
  stacks?: StackRows,
  lone: ReadonlySet<string> = new Set(),
) {
  const inset = kit.number("{part.boundary.zone.inset}")
  const heading = kit.number("{part.boundary.zone.icon}") + kit.number("{part.boundary.zone.gap}")
  const depthOf = ({ members }: Row): number =>
    Math.max(0, ...members.map(({ member, inner }) => (member.kind === "zone" ? 1 + depthOf(inner) : 0)))
  const deepest = depthOf(row)
  const cardTop = Math.max(heading, deepest * (inset + heading))
  const gutters = new Map<number, Gutter>()
  const columns = new Map<number, Gutter>()
  const zoneSides = new Map<string, Gutter>()
  const lay = (name: string, row: Row, depth: number, x: number, padding: typeof flat): LayoutFrame => {
    let left = x + padding.l
    const children = row.members.map(({ member, width, inner, bandInset }, index) => {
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
        zoneSides.set(member.name, { left: at, right: at + width })
        return solidZone(
          kit.part(
            "boundary",
            { name: key, outline: "zone", icon: member.icon },
            {
              ...fixedWidth(width),
              cell,
              children: [
                lay(`${key} holds`, inner, depth + 1, at + inset, { ...flat, l: tucked, r: tucked, b: bandInset }),
              ],
            },
          ),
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
                gap:
                  grouping === "band"
                    ? 2 * kit.number("{sizing.zoneService.rowGap}")
                    : kit.space(grouping === "compact" ? "{gap.related}" : "{gap.group}"),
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
          grouping === "band"
            ? tabbedField(kit, { name: key, width, content: column, bare: lone.has(member.name) })
            : kit.part(
                "boundary",
                { name: key, outline: grouping === "titled" ? "titled" : "band" },
                { ...fixedWidth(width), children: [column] },
              ),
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
  return {
    child: lay(stacks?.bands.length ? "System columns" : "System", row, 0, 0, { ...flat, ...side, t: top }),
    gutters,
    columns,
    zoneSides,
    cardTop: top + cardTop,
  }
}

export function zoneLayout(
  {
    parts,
    zones,
    links,
    path: given = [],
    limits,
    growth,
    neighboursOnly = false,
    routing = "automatic",
    form = "slide",
    emphasisePath: emphasis = false,
    plainLabels = false,
    dashed = () => false,
    cards = "labelled",
    spread = false,
    shaded = [],
    frame,
    poster = {},
    needsOver = true,
    headRoom = 0,
    spreadPorts = false,
    tiled = false,
    anatomy = false,
    offline = [],
    refuse,
  }: {
    readonly needsOver?: boolean
    readonly headRoom?: number
    readonly spreadPorts?: boolean
    readonly tiled?: boolean
    readonly anatomy?: boolean
    readonly offline?: readonly string[]
    readonly poster?: PosterOptions
    readonly parts: readonly ZonePart[]
    readonly zones: readonly Zone[]
    readonly links: readonly ZoneLink[]
    readonly path?: readonly string[]
    readonly limits: LayerLimits
    readonly growth: number
    readonly frame?: string
    readonly neighboursOnly?: boolean
    readonly routing?: "automatic" | "lanes"
    readonly form?: "slide" | "poster"
    readonly emphasisePath?: boolean
    readonly plainLabels?: boolean
    readonly dashed?: (link: ZoneLink) => boolean | Dash
    readonly cards?: CardText
    readonly spread?: boolean
    readonly shaded?: readonly string[]
    readonly refuse: Refuse
  },
  kit: Kit,
): { readonly child: LayoutFrame; readonly lanes: ReadonlyMap<string, readonly Channel[]> } {
  const layers = layersOf(parts, limits, refuse)
  const rankOf = ranksOf(parts, layers)
  const lit = anatomy && form === "slide" && given.length < 2 && !emphasis
  const path = lit ? longestRoute(links, rankOf) : given
  const emphasisePath = emphasis || lit
  const bands = bandsOf(parts, zones, layers, rankOf, refuse)
  const columnZones = zones.filter(({ name }) => !bands.some((band) => band.name === name.trim()))
  const stacked =
    form === "slide" &&
    (bands.length > 0 || links.some(({ from, to }) => rankOf.has(from) && rankOf.get(from) === rankOf.get(to)))
  const ordered = stacked ? columnOrder(parts, layers, bands) : []
  const next = new Map(
    ordered.flatMap((column) => column.slice(1).map((name, index) => [column[index]!, name] as const)),
  )
  checkLinks(links, rankOf, {
    zoned: form === "slide" || zones.length > 0,
    neighboursOnly,
    next,
    sameLayer: form === "poster",
    refuse,
    needsOver,
  })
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
  const framed =
    frame !== undefined &&
    frame.trim() !== "" &&
    ![...layers, ...parts.map(({ name }) => name.trim()), ...zones.map(({ name }) => name.trim())].includes(
      frame.trim(),
    )
      ? frame.trim()
      : undefined
  const keyFor = keysFor(parts, layers, framed === undefined ? zones : [...zones, { name: framed, icon: "" }])
  if (form === "poster") {
    return posterLayout(
      {
        ...(framed === undefined ? {} : { frame: framed }),
        ...poster,
        members: membersOf(zoned, columnZones, layers),
        parts,
        bands,
        within: zoned.within,
        links,
        path,
        emphasise: emphasisePath,
        spread,
        keyFor,
        cards,
        shaded,
        refuse,
      },
      anatomy ? zoneLook(kit) : kit,
    )
  }
  const fixed = routing === "lanes"
  const step = kit.number("{space.100}")
  const compact =
    cards === "symbol" && layers.some((layer) => parts.filter((part) => part.layer.trim() === layer).length > 2)
  const detail = compact ? "compact-symbol" : cards
  const visual = cards === "symbol" || cards === "service"
  const cables = connect(links, rankOf, cards)
  const across = cables.filter(({ start, end }) => start !== end)
  const vertical = cables.filter(({ start, end }) => start === end)
  const { labels, top } = linkRoom(across, step, kit, headRoom)
  let roomy: ReadonlyMap<number, number> =
    bands.length === 0
      ? labels
      : new Map([...labels].map(([rank, width]) => [rank, width + kit.number("{space.600}")] as const))
  const ancestors = new Map(
    bands.map((band) => {
      const parents = new Set<string>()
      for (let at = band.within; at !== ""; at = zoned.within.get(at)!) parents.add(at)
      return [band.name, parents] as const
    }),
  )
  const bandParents = new Set([...ancestors.values()].flatMap((parents) => [...parents]))
  const inset = kit.number("{part.boundary.zone.inset}")
  const marginAt = (rank: number) => (bands.some(({ low, high }) => low <= rank && rank <= high) ? inset : 0)
  const side = { l: marginAt(0), r: marginAt(layers.length - 1) }
  const pass = (room: ReadonlyMap<number, number>) => {
    const { card, row } = roomFor(membersOf(zoned, columnZones, layers), room, growth, keyFor, kit, {
      bands: bands.length > 0,
      side,
      bandParents,
      inset,
      icon: kit.number("{part.boundary.zone.icon}") + kit.number("{part.boundary.zone.iconGap}"),
    })
    const height = cardHeightOf(parts, card, kit, !stacked, detail, tiled, anatomy)
    const stacks = stacked
      ? stackRows(
          {
            parts,
            bands,
            columnZones: zoneBottoms(row, inset),
            ancestors,
            ordered,
            next,
            vertical,
            card,
            height,
            headRoom,
          },
          kit,
        )
      : undefined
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
      card,
      shaded,
      detail,
      tiled,
      anatomy,
      offline,
    )
    const { child, gutters, columns, zoneSides, cardTop } = zonedSystem(
      row,
      cardsIn,
      keyFor,
      fixed ? top : 0,
      side,
      kit,
      compact ? "compact" : cards === "symbol" && zones.length === 0 ? "band" : "titled",
      stacks,
      tiled
        ? new Set(layers.filter((layer) => parts.filter((part) => part.layer.trim() === layer).length === 1))
        : new Set(),
    )
    const clear = bands.length === 0 ? gutters : bandGutters(gutters, inset)
    const { lines, lanes, short } = zoneArrows(
      {
        cables: across,
        parts,
        layers,
        keyFor,
        fixed,
        gutters: clear,
        columns,
        step,
        emphasised: emphasisePath ? path : [],
        spread: spreadPorts,
        visual,
        ...(tiled
          ? {
              tile: {
                side: serviceLook(kit, compact ? "compact" : "spacious").tile,
                pitch: height + (compact ? kit.number("{gap.related}") : 2 * kit.number("{sizing.zoneService.rowGap}")),
              },
            }
          : {}),
        stacked:
          stacks === undefined
            ? undefined
            : {
                rows: stacks.cards,
                cardHeight: height,
                bands: bandRects(stacks.bands, columns, zoneSides, ancestors, kit),
                inset,
              },
      },
      kit,
    )
    return { card, row, height, stacks, child, columns, zoneSides, cardTop, lines, lanes, short }
  }
  let laid = pass(roomy)
  for (let tries = 0; tries < fixedFacts.bandWideningPasses && laid.short.size > 0; tries++) {
    roomy = widerRoom(roomy, laid.short)
    laid = pass(roomy)
  }
  const { stacks, child, columns, zoneSides, cardTop, lanes } = laid
  const dashes = new Map<string, Dash>(
    links.flatMap((link) => {
      const style = dashed(link)
      return style === false ? [] : [[`${keyFor(link.from)} to ${keyFor(link.to)}`, style === true ? "dash" : style]]
    }),
  )
  const downed = new Set(
    links
      .filter(({ from, to }) => offline.includes(from.trim()) || offline.includes(to.trim()))
      .map(({ from, to }) => `${keyFor(from)} to ${keyFor(to)}`),
  )
  const litNames = new Set(
    (emphasisePath ? path : []).slice(1).map((name, at) => `${keyFor(path[at]!)} to ${keyFor(name)}`),
  )
  const lines = dashedLines(laid.lines, dashes).map((line) =>
    tiled || anatomy ? routeLook(line, litNames.has(line.name), downed.has(line.name)) : line,
  )
  const frames =
    stacks === undefined ? [] : bandFrames(stacks.bands, columns, zoneSides, ancestors, cardTop, keyFor, kit)
  const upright =
    stacks === undefined
      ? []
      : dashedLines(
          verticalLinks(stacks.links, columns, cardTop, keyFor, kit, plainLabels, emphasisePath ? path : [], visual),
          dashes,
        )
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
