import type { Geometry } from "@airdesign/doom"
import type { Item } from "../../tree/index.js"
import { type Child, drawBlock, type PartNode } from "../../tree/index.js"
import { fixedFacts } from "../../tree/index.js"
import type { Kit } from "../../parts/index.js"
import type { CardText } from "../labels/index.js"
import { linkLabel, clearOfBands, bandShortfall, turnNear } from "./zone-link-room.js"
import { spreadEnds } from "./zone-spread.js"
export { linkRoom } from "./zone-link-room.js"
export { lineInLanes } from "./zone-spread.js"

export type ZoneLink = Item<"from" | "to" | "over", "says" | "protocolMeaning">
export type Channel = NonNullable<Extract<Geometry, { kind: "line" }>["channels"]>[number]
export type Gutter = { readonly left: number; readonly right: number }

export function laneArrow(
  arrow: PartNode,
  channels: readonly Channel[],
  { from, to, labelAt }: { readonly from: number; readonly to: number; readonly labelAt: number | undefined },
): Child {
  const geometry = arrow.props?.geometry
  if (
    typeof geometry !== "object" ||
    geometry.kind !== "line" ||
    !("start" in geometry) ||
    typeof geometry.start !== "object" ||
    !("node" in geometry.start) ||
    typeof geometry.end !== "object" ||
    !("node" in geometry.end)
  )
    throw new Error("A zone link needs attached line geometry")
  return drawBlock({
    type: arrow.type,
    name: arrow.name,
    props: {
      ...arrow.props,
      geometry: {
        ...geometry,
        start: { ...geometry.start, along: from },
        end: { ...geometry.end, along: to },
        ...(labelAt === undefined ? {} : { labelAt }),
        ...(channels.length === 0 ? {} : { channels }),
      },
    },
  })
}

export function connect(links: readonly ZoneLink[], rankOf: ReadonlyMap<string, number>, cards: CardText = "labelled") {
  return links.map(({ from, to, over, says }) => ({
    from,
    to,
    label: linkLabel(says, over, cards),
    start: rankOf.get(from)!,
    end: rankOf.get(to)!,
  }))
}

export type Cable = ReturnType<typeof connect>[number]

function nested(
  users: readonly number[],
  ranks: readonly (readonly [number, number])[],
  spanOf: (index: number) => readonly [number, number],
) {
  const key = (index: number) => {
    const [start, end] = spanOf(index)
    const [from, to] = ranks[index]!
    const turn = Math.sign(end - start) * Math.sign(to - from)
    return turn === 0 ? 0 : -turn * start
  }
  return users.toSorted((one, two) => key(one) - key(two))
}

function gutterLanes(
  ranks: readonly (readonly [number, number])[],
  gutters: ReadonlyMap<number, Gutter>,
  step: number,
  padding: number,
  spanOf?: (index: number) => readonly [number, number],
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
  return each.map((ends, index): readonly Channel[] => {
    const lane = (rank: number): Channel => {
      const { left, right } = gutters.get(rank)!
      const users = spanOf === undefined ? taken.get(rank)! : nested(taken.get(rank)!, ranks, spanOf)
      const width = right - left
      const slots = users.length + 1
      const inset = Math.min(padding, Math.max(0, (width - slots * step) * fixedFacts.half))
      return { axis: "x", at: left + inset + ((width - 2 * inset) * (users.indexOf(index) + 1)) / slots }
    }
    const [first, last] = ends
    if (last === undefined) return [lane(first!)]
    rows += 1
    return [lane(first!), { axis: "y", at: step * rows }, lane(last)]
  })
}

export type Leg = {
  readonly x: number
  readonly end: number
  readonly from: number
  readonly to: number
}

export function zoneArrows(
  {
    cables,
    parts,
    layers,
    keyFor,
    fixed,
    gutters,
    columns,
    step,
    stacked,
    emphasised = [],
    spread = false,
    tile,
    visual = false,
    nearSource = false,
    rowPitch,
  }: {
    readonly nearSource?: boolean
    readonly rowPitch?: number
    readonly spread?: boolean
    readonly tile?: { readonly side: number; readonly pitch: number }
    readonly visual?: boolean
    readonly cables: readonly Cable[]
    readonly parts: readonly { readonly name: string; readonly layer: string }[]
    readonly layers: readonly string[]
    readonly keyFor: (name: string) => string
    readonly fixed: boolean
    readonly gutters: ReadonlyMap<number, Gutter>
    readonly columns: ReadonlyMap<number, Gutter>
    readonly step: number
    readonly stacked?:
      | {
          readonly rows: ReadonlyMap<string, number>
          readonly cardHeight: number
          readonly bands?: readonly { readonly x: number; readonly y: number; readonly w: number; readonly h: number }[]
          readonly inset?: number
        }
      | undefined
    readonly emphasised?: readonly string[]
  },
  kit: Kit,
): {
  readonly lines: readonly Child[]
  readonly lanes: ReadonlyMap<string, readonly Channel[]>
  readonly short: ReadonlyMap<number, number>
  readonly legs: ReadonlyMap<string, Leg>
} {
  const short = new Map<number, number>()
  const legs = new Map<string, Leg>()
  const heightOf = (card: string, along: number) =>
    tile === undefined ? undefined : rows.get(card)! * (rowPitch ?? tile.pitch) + along * tile.side
  const ranks = cables.map(({ start, end }) => [start, end] as const)
  const rows =
    stacked?.rows ??
    new Map(
      layers.flatMap((layer) =>
        parts.filter((part) => part.layer.trim() === layer).map(({ name }, row) => [name, row] as const),
      ),
    )
  const ports = new Map<string, { readonly index: number; readonly other: number }[]>()
  const order = new Map(parts.map(({ name }, index) => [name, index]))
  const portKey = (card: string, own: number, other: number) => `${card}:${other > own ? "right" : "left"}`
  for (const [index, { from, to, start, end }] of cables.entries()) {
    for (const [card, rank, target, opposite] of [
      [from, start, to, end],
      [to, end, from, start],
    ] as const) {
      const key = portKey(card, rank, opposite)
      const used = ports.get(key) ?? []
      used.push({ index, other: tile ? rows.get(target)! : order.get(target)! })
      ports.set(key, used)
    }
  }
  for (const used of ports.values()) used.sort((a, b) => a.other - b.other)
  const along = (card: string, own: number, other: number, index: number) => {
    const used = ports.get(portKey(card, own, other))!
    if (used.length === 1) return undefined
    const slot = used.findIndex((port) => port.index === index)
    if (tile && nearSource) return spreadFrom + ((1 - 2 * spreadFrom) * slot) / (used.length - 1)
    if (tile) {
      const middle = used.findIndex((port) => port.other === rows.get(card))
      if (middle < 0) return (slot + fixedFacts.half) / used.length
      const count = slot < middle ? middle + 1 : used.length - middle
      return fixedFacts.half + (slot - middle) / (2 * count)
    }
    return (slot + 1) / (used.length + 1)
  }
  const padding = stacked === undefined ? 0 : kit.number("{space.300}")
  const routed = fixed ? gutterLanes(ranks, gutters, step, padding) : undefined
  const lanes = new Map<string, readonly Channel[]>()
  const turns = new Map<string, number>()
  const spreadFrom = kit.number("{sizing.zoneService.portEdge}")
  const lines = cables.map(({ from, to, label, start, end }, index) => {
    const name = `${keyFor(from)} to ${keyFor(to)}`
    const direction = start < end ? "right" : "left"
    const arrow = kit.part("arrow", {
      name,
      from: keyFor(from),
      to: keyFor(to),
      label,
      direction,
      ...(visual ? { treatment: "path" } : {}),
      ...(emphasised.some((name, at) => name === to && emphasised[at - 1] === from) ? { emphasis: "emphasised" } : {}),
    })
    let channels = routed?.[index]
    const fromAlong = along(from, start, end, index)
    const toAlong = along(to, end, start, index)
    if (channels === undefined) return spread ? spreadEnds(arrow, fromAlong, toAlong) : arrow
    const sameRow = Math.abs(start - end) === 1 && rows.get(from) === rows.get(to)
    const departure = fromAlong ?? (sameRow ? toAlong : undefined) ?? fixedFacts.half
    const landing = toAlong ?? (sameRow ? fromAlong : undefined) ?? fixedFacts.half
    let labelAt: number | undefined
    if (Math.abs(start - end) === 1) {
      const gutter = gutters.get(Math.min(start, end))!
      const fromX = columns.get(start)![direction === "right" ? "right" : "left"]
      const toX = columns.get(end)![direction === "right" ? "left" : "right"]
      if (sameRow && departure === landing) {
        labelAt = ((gutter.left + gutter.right) / 2 - fromX) / (toX - fromX)
        const y = heightOf(from, departure)
        if (y !== undefined) legs.set(name, { x: (gutter.left + gutter.right) / 2, end: toX, from: y, to: y })
      } else if (nearSource && tile) {
        const rise = Math.abs((rows.get(to)! - rows.get(from)!) * tile.pitch + (landing - departure) * tile.side)
        const turn = turnNear({
          start,
          end,
          fromX,
          toX,
          gutter,
          rise,
          step,
          turns,
          into: toAlong !== undefined && fromAlong === undefined,
        })
        channels = [{ axis: "x", at: turn.lane }]
        labelAt = turn.labelAt
        legs.set(name, {
          x: turn.lane,
          end: toX,
          from: heightOf(from, departure)!,
          to: heightOf(to, landing)!,
        })
      } else if (tile && (fromAlong === undefined) !== (toAlong === undefined)) {
        const dx = Math.abs(toX - fromX) + columns.get(start)!.right - columns.get(start)!.left - tile.side
        const dy = (rows.get(to)! - rows.get(from)!) * tile.pitch + (landing - departure) * tile.side
        const toLabel = dx / 2 / (dx + Math.abs(dy))
        const inset = Math.sign(toX - fromX) * step
        channels = [{ axis: "x", at: fromAlong === undefined ? toX - inset : fromX + inset }]
        labelAt = fromAlong === undefined ? toLabel : 1 - toLabel
      } else if (spread && !stacked) {
        channels = [{ axis: "x", at: (gutter.left + gutter.right) / 2 }]
        labelAt = fixedFacts.half
      } else if (stacked !== undefined && nearSource) {
        const rise = Math.abs(
          rows.get(to)! + landing * stacked.cardHeight - (rows.get(from)! + departure * stacked.cardHeight),
        )
        const turn = turnNear({
          start,
          end,
          fromX,
          toX,
          gutter,
          rise,
          step,
          turns,
          into: toAlong !== undefined && fromAlong === undefined,
        })
        channels = [{ axis: "x", at: turn.lane }, ...channels.slice(1)]
        labelAt = turn.labelAt
      } else if (stacked !== undefined) {
        const words = kit.labelSize(label, "caption")
        const clear = 2 * step
        const head = kit.number("{space.300}")
        const platePad = kit.number("{space.050}")
        const plate = { w: words.w + 2 * platePad, h: words.h + 2 * platePad }
        const bands = stacked.bands ?? []
        const inset = stacked.inset ?? 0
        const departing = rows.get(from)! + departure * stacked.cardHeight
        const arriving = rows.get(to)! + landing * stacked.cardHeight
        const rise = Math.abs(departing - arriving)
        const outside = (lane: number) =>
          Math.max(0, gutter.left - (lane - plate.w / 2), lane + plate.w / 2 - gutter.right)
        const across = bands.filter(({ x, w }) => x <= gutter.left && x + w >= gutter.right)
        const beside = bands.filter((band) => !across.includes(band))
        const placeAt = (lane: number) => {
          const first = Math.abs(lane - fromX)
          const last = Math.abs(toX - lane)
          const length = first + rise + last
          const along = clearOfBands({ lane, from: departing, to: arriving, plate, bands, inset, step })
          if (along !== undefined) return { labelAt: (first + along) / length, missing: outside(lane) }
          const middle = (departing + arriving) * fixedFacts.half
          if (bandShortfall({ lane, at: middle, plate, bands: across, inset }) > 0) {
            const early = plate.w + clear - first
            const late = plate.w + clear + head - last
            return early <= late
              ? { labelAt: (first * fixedFacts.half) / length, missing: Math.max(0, Math.ceil(early)), side: step }
              : {
                  labelAt: (length - (last + head) * fixedFacts.half) / length,
                  missing: Math.max(0, Math.ceil(late)),
                  side: step,
                }
          }
          if (rise >= words.h + clear)
            return {
              labelAt: (first + rise * fixedFacts.half) / length,
              missing: Math.max(outside(lane), bandShortfall({ lane, at: middle, plate, bands: beside, inset })),
            }
          if (first >= words.w + clear) return { labelAt: (first * fixedFacts.half) / length, missing: 0 }
          return { labelAt: (length - (last + head) * fixedFacts.half) / length, missing: 0 }
        }
        const lane = channels[0]!.at
        let placed = placeAt(lane)
        if (placed.missing > 0) {
          const others = (routed ?? []).flatMap((each, other) =>
            other === index
              ? []
              : each.flatMap(({ axis, at }) => (axis === "x" && at > gutter.left && at < gutter.right ? [at] : [])),
          )
          const side = "side" in placed ? placed.side : plate.w / 2
          const fits = (at: number) =>
            at - side >= gutter.left &&
            at + side <= gutter.right &&
            others.every((other) => Math.abs(other - at) >= step && (other - lane) * (other - at) > 0) &&
            placeAt(at).missing === 0
          const moved = [lane - placed.missing, lane + placed.missing].find(fits)
          if (moved === undefined) {
            const rank = Math.min(start, end)
            short.set(rank, Math.max(short.get(rank) ?? 0, placed.missing))
          } else {
            channels = [{ axis: "x", at: moved }, ...channels.slice(1)]
            placed = placeAt(moved)
          }
        }
        labelAt = placed.labelAt
      }
    }
    lanes.set(name, channels)
    return laneArrow(arrow, channels, { from: departure, to: landing, labelAt })
  })
  return { lines, lanes, short, legs }
}

export type LaneAnchor = Gutter & {
  readonly y: number
  readonly lower: boolean
  readonly path: readonly { readonly x: number; readonly y: number }[]
}
export type LinkLook = { readonly active: boolean; readonly label: string }

export function zoneLinks(
  {
    links,
    rankOf,
    gutters,
    keyFor,
    fixed,
    lookFor,
    portY,
  }: {
    readonly links: readonly ZoneLink[]
    readonly rankOf: ReadonlyMap<string, number>
    readonly gutters: ReadonlyMap<number, Gutter>
    readonly keyFor: (name: string) => string
    readonly fixed: boolean
    readonly lookFor: ((link: ZoneLink) => LinkLook) | undefined
    readonly portY: (name: string, rank: number, along: number) => number
  },
  kit: Kit,
): {
  readonly lines: readonly Child[]
  readonly lanes: ReadonlyMap<string, readonly Channel[]>
  readonly anchors: ReadonlyMap<string, LaneAnchor>
  readonly top: number
} {
  const ranks = links.map(({ from, to }) => [rankOf.get(from)!, rankOf.get(to)!] as const)
  const step = kit.number("{space.100}")
  const lanes = new Map<string, readonly Channel[]>()
  const anchors = new Map<string, LaneAnchor>()
  const port = (part: string, other: string, index: number) => {
    const side = Math.sign(rankOf.get(other)! - rankOf.get(part)!)
    const sharing = links.flatMap(({ from, to }, at) => {
      const peer = from === part ? to : to === part ? from : undefined
      return peer !== undefined && Math.sign(rankOf.get(peer)! - rankOf.get(part)!) === side ? [at] : []
    })
    const parallel =
      sharing.length === 2 &&
      links[sharing[0]!]!.from !== links[sharing[1]!]!.from &&
      links[sharing[0]!]!.to !== links[sharing[1]!]!.to
    const slot = sharing.indexOf(index)
    return parallel ? (slot + 1 / 2) / sharing.length : (slot + 1) / (sharing.length + 1)
  }
  const spanOf = (index: number): readonly [number, number] => {
    const { from, to } = links[index]!
    const [start, end] = ranks[index]!
    return [portY(from, start, port(from, to, index)), portY(to, end, port(to, from, index))]
  }
  const routed = fixed ? gutterLanes(ranks, gutters, step, 0, lookFor === undefined ? undefined : spanOf) : undefined
  const long = ranks.filter(([from, to]) => Math.abs(from - to) > 1).length
  const top = fixed && long > 0 ? step * (long + 1) : 0
  const lines = links.map((link, index) => {
    const { from, to, over } = link
    const name = `${keyFor(from)} to ${keyFor(to)}`
    const [start, end] = ranks[index]!
    const direction = start < end ? "right" : "left"
    const look = lookFor?.(link)
    const arrow = kit.part("arrow", {
      name,
      from: keyFor(from),
      to: keyFor(to),
      label: look?.label ?? over.trim(),
      direction,
      ...(look === undefined ? {} : { emphasis: look.active ? "emphasised" : "muted" }),
    })
    let channels = routed?.[index]
    if (channels === undefined) return arrow
    const geometry = arrow.props?.geometry
    if (typeof geometry !== "object" || geometry.kind !== "line") throw new Error("A zone link needs line geometry")
    lanes.set(name, channels)
    if (look !== undefined && "start" in geometry && "node" in geometry.start && "node" in geometry.end) {
      const startPort = port(from, to, index)
      const endPort = port(to, from, index)
      const gutter = gutters.get(start < end ? start : start - 1)!
      const y = top + portY(from, start, startPort)
      const endY = top + portY(to, end, endPort)
      const channel = channels[0]!.at
      const first = start < end ? gutter.left : gutter.right
      const last = start < end ? gutter.right : gutter.left
      const startLength = Math.abs(first - channel)
      const endLength = Math.abs(last - channel)
      const atEnd = endLength >= startLength
      const edge = atEnd ? last : first
      const level = y === endY
      const terminal = atEnd ? endPort : startPort
      const other = atEnd ? startPort : endPort
      const along = terminal === 1 / 2 ? other : terminal
      const branches = startPort !== endPort
      const lower = atEnd ? endY > y : y > endY
      anchors.set(name, {
        left: level ? gutter.left : Math.min(edge, channel),
        right: level ? gutter.right : Math.max(edge, channel),
        y: atEnd ? endY : y,
        lower: level || (branches && along !== 1 / 2) ? along > 1 / 2 : lower,
        path: [
          { x: first, y },
          { x: channel, y },
          { x: channel, y: endY },
          { x: last, y: endY },
        ],
      })
      const strokes = arrow.props?.strokes
      const labelShare = kit.number("{sizing.stepRoute.labelAt}")
      const routeLength = startLength + Math.abs(endY - y) + endLength
      const terminalShare = (atEnd ? endLength : startLength) / (2 * routeLength)
      const labelAt = branches ? (atEnd ? 1 - terminalShare : terminalShare) : atEnd ? labelShare : 1 - labelShare
      return drawBlock({
        type: arrow.type,
        name,
        props: {
          ...arrow.props,
          ...(!look.active && Array.isArray(strokes)
            ? { strokes: strokes.map((stroke) => ({ ...stroke, opacity: "{opacity.650}" })) }
            : {}),
          geometry: {
            ...geometry,
            channels,
            ...(level && !branches ? {} : { labelAt }),
            start: { ...geometry.start, along: startPort },
            end: { ...geometry.end, along: endPort },
          },
        },
      })
    }
    return drawBlock({ type: arrow.type, name, props: { ...arrow.props, geometry: { ...geometry, channels } } })
  })
  return { lines, lanes, anchors, top }
}
