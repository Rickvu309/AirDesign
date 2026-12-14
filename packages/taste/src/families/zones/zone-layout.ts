import { fixedFacts, quote } from "../../tree/index.js"
import { type Item, keysOf } from "../../tree/index.js"
import { type Child, drawBlock, type LayoutFrame, type Place, type TemplateNode } from "../../tree/index.js"
import type { Kit } from "../../parts/index.js"
import {
  bandFrames,
  bandGutters,
  bandRects,
  bandsOf,
  columnOrder,
  stackRows,
  verticalLinks,
  widerRoom,
} from "./zone-bands.js"
import { roomFor, zoneBottoms } from "./zone-column-room.js"
import { membersOf } from "./zone-members.js"
import type { CardText } from "../labels/index.js"
import { cardHeightOf, cardsFor } from "./zone-node-cards.js"
import { serviceLook } from "./service-card.js"
import { zonedSystem } from "./zone-system.js"
import { litLines } from "./zone-route-look.js"
import { layerClash } from "./layer-clash.js"
import { type Dash, dashedLines } from "./zone-dashes.js"
import { posterLayout, type PosterOptions } from "./zone-poster.js"
import { checkPath } from "./zone-path.js"
import { type Channel, connect, type Leg, linkRoom, zoneArrows, type ZoneLink } from "./zone-links.js"
import { checkLinks } from "./zone-check-links.js"
import { routeIn } from "./zone-route.js"
import { stepOnLine } from "../labels/index.js"
export { checkLinks } from "./zone-check-links.js"

export type { ZoneLink } from "./zone-links.js"
export type ZoneStep = Item<"from" | "to" | "does">
export type ZonePart = Item<
  "name" | "layer" | "type" | "technology" | "does",
  "icon" | "number" | "zone" | "lane" | "text"
>
export type Zone = Item<"name" | "icon", "within" | "does" | "kind">

export type Refuse = (field: string, note: string) => never
export type WalkStep = {
  readonly from: string
  readonly to: string
  readonly number: number
  readonly action: string
  readonly protocol: string
}
export type LayerLimits = { readonly most: number; readonly across: number }
export type KeyFor = (name: string) => string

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

function backdrop(frames: readonly Child[]): Child {
  const boxes = frames.flatMap((frame) => {
    const placed = frame.props?.box
    return typeof placed === "object" && typeof placed.w === "number" && typeof placed.h === "number" ? [placed] : []
  })
  const x = Math.min(...boxes.map((each) => Number(each.x)))
  const y = Math.min(...boxes.map((each) => Number(each.y)))
  const w = Math.max(...boxes.map((each) => Number(each.x) + Number(each.w))) - x
  const h = Math.max(...boxes.map((each) => Number(each.y) + Number(each.h))) - y
  return drawBlock({
    type: "frame",
    name: "Zone backdrop",
    props: {
      box: { ...box(w, h), x, y },
      sizing: { w: "fixed", h: "fixed" },
      absolute: true,
      strokes: [{ kind: "solid", color: { var: "background" }, opacity: 0 }],
      stroke: { weight: 0, align: "inside", dash: "solid" },
    },
  } as TemplateNode)
}

export function zoneLayout(
  {
    parts,
    zones,
    links: linksGiven,
    path: given = [],
    limits,
    growth,
    neighboursOnly = false,
    routing = "automatic",
    form = "slide",
    emphasisePath: emphasis = false,
    plainLabels = false,
    dashed = () => false,
    cards: cardsGiven = "labelled",
    spread = false,
    shaded = [],
    frame,
    poster = {},
    needsOver = true,
    headRoom = 0,
    spreadPorts = false,
    tiled: tiledGiven = false,
    anatomy: anatomyGiven = false,
    fields: fieldsGiven = false,
    tile,
    marked = [],
    hops = [],
    offline = [],
    route,
    steps = [],
    refuse,
  }: {
    readonly steps?: readonly WalkStep[]
    readonly needsOver?: boolean
    readonly headRoom?: number
    readonly spreadPorts?: boolean
    readonly tiled?: boolean
    readonly anatomy?: boolean
    readonly fields?: boolean
    readonly tile?: "row" | "compact"
    readonly marked?: readonly string[]
    readonly hops?: readonly { readonly from: string; readonly to: string }[]
    readonly offline?: readonly string[]
    readonly route?: { readonly given: readonly string[]; readonly sample: readonly string[] }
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
  const fields = fieldsGiven && form === "slide" && kit.number("{sizing.zoneService.fields}") > 0
  const walkRoom = fields && steps.length > 0 ? kit.number("{space.300}") : 0
  const walk = steps.map((step) => ({ ...step, action: inLines(step.action, kit.number(stepLines)) }))
  const said = (link: ZoneLink) =>
    walk.filter(({ from, to }) => from === link.from.trim() && to === link.to.trim()).map(({ action }) => action)
  const links = linksGiven.map((link) => (said(link).length === 0 ? link : { ...link, says: said(link).join("\n") }))
  const layers = layersOf(parts, limits, refuse)
  const crowded = layers.some((layer) => parts.filter((part) => part.layer.trim() === layer).length > 1)
  const rowed = fields && (crowded || tile === "row") && kit.number("{sizing.zoneService.stack}") === 0
  const tiled = tiledGiven || (fields && !rowed)
  const anatomy = anatomyGiven || (fieldsGiven && form === "slide")
  const cards: CardText = fields && !rowed ? "symbol" : cardsGiven
  const beside = rowed ? "row" : "beside"
  const rankOf = ranksOf(parts, layers)
  const path = routeIn(given, route, parts, links, offline, rankOf)
  const emphasisePath = emphasis || route !== undefined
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
      kit,
    )
  }
  const fixed = routing === "lanes"
  const step = kit.number("{space.100}")
  const compact =
    cards === "symbol" &&
    ((fields && (crowded || tile !== undefined)) ||
      layers.some((layer) => parts.filter((part) => part.layer.trim() === layer).length > 2))
  const detail = compact ? "compact-symbol" : cards
  const visual = cards === "symbol" || cards === "service"
  const cables = connect(links, rankOf, fields ? "symbol" : cards)
  const across = cables.filter(({ start, end }) => start !== end)
  const vertical = cables.filter(({ start, end }) => start === end)
  const { labels, top } = linkRoom(
    across,
    step,
    kit,
    fields && crowded ? headRoom + kit.number("{sizing.zoneService.turnRoom}") : headRoom,
    fields,
  )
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
  const banded = new Set(bands.map(({ name }) => name))
  const pass = (room: ReadonlyMap<number, number>) => {
    const widened = fields ? growth * kit.number("{sizing.zoneService.widen}") : growth
    const { card, row } = roomFor(membersOf(zoned, columnZones, layers), room, widened, keyFor, kit, {
      bands: bands.length > 0,
      side,
      bandParents,
      inset,
      icon: kit.number("{part.boundary.zone.icon}") + kit.number("{part.boundary.zone.iconGap}"),
      ...(fields
        ? { tab: 2 * kit.number("{space.300}"), columnTab: zones.length === 0 ? 2 * kit.number("{space.300}") : 0 }
        : {}),
    })
    const height = cardHeightOf(parts, card, kit, !stacked, detail, tiled, anatomy, beside)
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
            fields,
          },
          kit,
        )
      : undefined
    const cardsIn = cardsFor(
      fields && stacks !== undefined ? parts.filter(({ zone = "" }) => !banded.has(zone.trim())) : parts,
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
      beside,
      marked,
    )
    const { child, gutters, columns, zoneSides, cardTop } = zonedSystem(
      row,
      cardsIn,
      keyFor,
      fixed ? top : 0,
      side,
      kit,
      fields
        ? zones.length === 0
          ? "band"
          : "titled"
        : compact
          ? "compact"
          : cards === "symbol" && zones.length === 0
            ? "band"
            : "titled",
      stacks,
      tiled
        ? new Set(layers.filter((layer) => parts.filter((part) => part.layer.trim() === layer).length === 1))
        : new Set(),
      fields,
      walkRoom,
    )
    const clear = bands.length === 0 ? gutters : bandGutters(gutters, inset)
    const { lines, lanes, short, legs } = zoneArrows(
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
        nearSource: fields,
        ...(walkRoom > 0
          ? {
              rowPitch:
                height +
                walkRoom +
                (zones.length === 0 ? 2 * kit.number("{sizing.zoneService.rowGap}") : kit.number("{gap.group}")),
            }
          : {}),
        ...(tiled
          ? {
              tile: {
                side: serviceLook(kit, compact ? "compact" : "spacious").tile,
                pitch:
                  height +
                  walkRoom +
                  (compact ? kit.number("{gap.related}") : 2 * kit.number("{sizing.zoneService.rowGap}")),
              },
            }
          : fields && stacks === undefined
            ? {
                tile: {
                  side: height,
                  pitch:
                    height +
                    walkRoom +
                    (zones.length === 0 ? 2 * kit.number("{sizing.zoneService.rowGap}") : kit.number("{gap.group}")),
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
    return { card, row, height, stacks, child, columns, zoneSides, cardTop, lines, lanes, short, legs }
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
  const lightUp = (drawn: readonly Child[]) =>
    tiled || anatomy ? litLines(drawn, { links, path: emphasisePath ? path : [], hops, offline, keyFor }) : drawn
  const walked = walkMarks(walk, laid.legs, cardTop, keyFor, kit)
  const lines = lightUp(dashedLines(laid.lines, dashes)).map((line) =>
    walked.links.has(line.name) && line.type === "shape" && "props" in line && line.props !== undefined
      ? drawBlock({
          type: line.type,
          name: line.name,
          props: Object.fromEntries(Object.entries(line.props).filter(([key]) => key !== "text")),
        } as TemplateNode)
      : line,
  )
  const held =
    fields && stacks !== undefined
      ? (band: string, field: { readonly x: number; readonly y: number }) => {
          const inBand = parts.filter(({ zone = "" }) => zone.trim() === band)
          const cardsOf = cardsFor(
            inBand,
            path,
            keyFor,
            (name) => ({
              box: {
                ...box(laid.card, laid.height),
                x: columns.get(rankOf.get(name)!)!.left - field.x,
                y: stacks.cards.get(name)! - field.y,
              },
              sizing: { w: "fixed", h: "fixed" },
              absolute: true,
            }),
            kit,
            laid.card,
            shaded,
            detail,
            tiled,
            anatomy,
            offline,
            beside,
            marked,
          )
          return layers.flatMap((layer) => cardsOf(layer))
        }
      : undefined
  const frames =
    stacks === undefined ? [] : bandFrames(stacks.bands, columns, zoneSides, ancestors, cardTop, keyFor, kit, held)
  const upright =
    stacks === undefined
      ? []
      : lightUp(
          dashedLines(
            verticalLinks(stacks.links, columns, cardTop, keyFor, kit, plainLabels, emphasisePath ? path : [], visual),
            dashes,
          ),
        )
  const drawing: LayoutFrame =
    bands.length === 0
      ? { ...child, children: [...child.children, ...lines, ...upright, ...walked.marks] }
      : {
          type: "frame",
          name: "System",
          props: { sizing: hugging },
          children: fields
            ? [{ ...child, children: [...child.children, backdrop(frames)] }, ...frames, ...lines, ...upright]
            : [child, ...frames, ...lines, ...upright],
        }
  return { child: drawing, lanes }
}

const stepLines = "{sizing.zoneService.stepLines}"

function inLines(words: string, most: number): string {
  const each = words.trim().split(/\s+/u)
  if (most < 2 || each.length < 2) return words.trim()
  const half = words.trim().length / 2
  let split = 1
  for (let at = 1; at < each.length; at += 1)
    if (Math.abs(each.slice(0, at).join(" ").length - half) < Math.abs(each.slice(0, split).join(" ").length - half))
      split = at
  return `${each.slice(0, split).join(" ")}\n${each.slice(split).join(" ")}`
}

function walkMarks(
  steps: readonly WalkStep[],
  legs: ReadonlyMap<string, Leg>,
  top: number,
  keyFor: KeyFor,
  kit: Kit,
): { readonly links: ReadonlySet<string>; readonly marks: readonly Child[] } {
  const links = new Set<string>()
  const counted = new Map<string, number>()
  const pitch = kit.number("{part.marker-number.step}") + 2 * kit.number("{part.marker-number.step.ring}")
  const marks = steps.flatMap(({ from, to, number, action, protocol }) => {
    const name = `${keyFor(from)} to ${keyFor(to)}`
    const leg = legs.get(name)
    if (leg === undefined) return []
    links.add(name)
    const nth = counted.get(name) ?? 0
    counted.set(name, nth + 1)
    const upright = Math.abs(leg.to - leg.from) >= pitch + 2 * kit.number("{space.100}")
    const toward = Math.sign(leg.end - leg.x) || 1
    const shift = nth * pitch
    return stepOnLine(kit, {
      name: `Step ${String(number)}`,
      number,
      at: upright
        ? { x: leg.x, y: top + (leg.from + leg.to) / 2 + shift * Math.sign(leg.to - leg.from) }
        : { x: (leg.from === leg.to ? leg.x : (leg.x + leg.end) / 2) + shift * toward, y: top + leg.to },
      leg: upright ? "upright" : "level",
      open: toward > 0 ? "right" : "left",
      action,
      protocol,
    })
  })
  return { links, marks }
}
