import type { Box, Geometry, Point } from "@airdesign/doom"
import { type Child, drawBlock, spendBuild, quote } from "../../tree/index.js"
import { fixedFacts } from "../../tree/index.js"
import type { Kit } from "../../parts/index.js"
import type { RowsInput } from "./rows-fit.js"
import { reorderable } from "./rows-order.js"
import { twoWords } from "../pipelines/index.js"

type Line = Extract<Geometry, { kind: "line" }>
export type Channel = NonNullable<Line["channels"]>[number]
type Rect = Pick<Box, "x" | "y" | "w" | "h">
type Direction = "right" | "right-right" | "left" | "left-left" | "down" | "down-down" | "up" | "up-up"
type Segment = { readonly from: Point; readonly to: Point; readonly axis: Channel["axis"]; readonly length: number }
export type Whole = { readonly card: Rect; readonly text: Rect; readonly name: string }

type Route = {
  readonly channel: Channel
  readonly direction: Direction
  readonly departure: number
  readonly landing: number
  readonly segments: readonly Segment[]
  readonly label: string
  readonly labelAt: number
  readonly plate: Rect
  readonly beside?: "left" | "right"
  readonly wholeFrom: boolean
  readonly wholeTo: boolean
}

export type Gutter = { readonly axis: Channel["axis"]; readonly low: number; readonly high: number }

const thirds = fixedFacts.thirdsInWhole
const ports = [fixedFacts.half, 1 / thirds, 1 - 1 / thirds]

const across = (axis: Channel["axis"]) => (axis === "x" ? "y" : "x")
const sideSize = (box: Rect, axis: Channel["axis"]) => (axis === "x" ? box.w : box.h)
const anchor = (box: Rect, axis: Channel["axis"], far: boolean, port: number): Point => ({
  ...box,
  [axis]: box[axis] + (far ? sideSize(box, axis) : 0),
  [across(axis)]: box[across(axis)] + sideSize(box, across(axis)) * port,
})

function touches(segment: Segment, box: Rect) {
  const { from, to, axis } = segment
  const other = across(axis)
  return (
    Math.max(from[axis], to[axis]) >= box[axis] &&
    Math.min(from[axis], to[axis]) <= box[axis] + sideSize(box, axis) &&
    from[other] >= box[other] &&
    from[other] <= box[other] + sideSize(box, other)
  )
}

function stripe({ from, to }: Segment): Rect {
  return {
    x: Math.min(from.x, to.x),
    y: Math.min(from.y, to.y),
    w: Math.abs(from.x - to.x),
    h: Math.abs(from.y - to.y),
  }
}

function clearOfOwn(segments: readonly Segment[], plate: Rect, carrier: number, textSlack: number) {
  const x = plate.w * textSlack
  const room = { x: plate.x - x, y: plate.y, w: plate.w + 2 * x, h: plate.h }
  return segments.every((segment, at) => at === carrier || !touches(segment, room))
}

function overlaps(a: Rect, b: Rect) {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
}

function segmentsOf(points: readonly Point[]): Segment[] {
  const segments: Segment[] = []
  for (const [index, to] of points.slice(1).entries()) {
    const from = points[index]!
    const axis = Math.abs(from.x - to.x) < fixedFacts.connectorTolerance ? "y" : "x"
    const length = Math.abs(to[axis] - from[axis])
    if (length < fixedFacts.connectorTolerance) continue
    const prior = segments.at(-1)
    if (prior?.axis === axis) segments.pop()
    segments.push({
      from: prior?.axis === axis ? prior.from : from,
      to,
      axis,
      length: (prior?.axis === axis ? prior.length : 0) + length,
    })
  }
  return segments
}

function labelOf(words: string, over: string, width: number, kit: Kit) {
  const protocol = over.trim()
  if (words === "") return protocol
  const below = protocol === "" ? "" : `\n${protocol}`
  if (kit.labelSize(`**${words}**`).w <= width) return `${words}${below}`
  const action = words.split(/\s+/u)
  const measured = (line: (at: number) => string) => {
    const known = new Map<number, number>()
    return (at: number) => known.get(at) ?? known.set(at, kit.labelSize(line(at)).w).get(at)!
  }
  const two = narrowest(
    action.length - 1,
    measured((at) => action.slice(0, at + 1).join(" ")),
    measured((at) => action.slice(at + 1).join(" ")),
  )
  return `${action.slice(0, two.at + 1).join(" ")}\n${action.slice(two.at + 1).join(" ")}${below}`
}

function narrowest(count: number, rising: (at: number) => number, falling: (at: number) => number, floor = 0) {
  let low = 0
  let high = count
  while (low < high) {
    const middle = Math.floor((low + high) / 2)
    if (rising(middle) >= falling(middle)) high = middle
    else low = middle + 1
  }
  const at = low === count || (low > 0 && falling(low - 1) <= rising(low)) ? low - 1 : low
  const wider = Math.max(rising(at), falling(at))
  if (wider > floor) return { at, width: wider }
  let first = 0
  let last = at
  while (first < last) {
    const middle = Math.floor((first + last) / 2)
    if (falling(middle) <= floor) last = middle
    else first = middle + 1
  }
  return { at: first, width: floor }
}

const labelChars = fixedFacts.linkLabelChars

function mostThatFits(least: number, most: number, fits: (count: number) => boolean) {
  if (most < least || !fits(least)) return least - 1
  let held = least
  let over = most + 1
  while (over - held > 1) {
    const middle = Math.floor((held + over) / 2)
    if (fits(middle)) held = middle
    else over = middle
  }
  return held
}

function longestHeld(says: string, fits: (words: string) => boolean) {
  const words = says.split(/\s+/u)
  let room = 0
  let length = -1
  while (room < words.length && length + 1 + words[room]!.length <= labelChars) {
    length += 1 + words[room]!.length
    room += 1
  }
  const count = mostThatFits(2, room, (count) => fits(words.slice(0, count).join(" ")))
  return count < 2 ? 0 : words.slice(0, count).join(" ").length
}

function gutterLimit(name: string, says: string, over: string, laneFor: (what: string, how: string) => unknown) {
  if (laneFor("", "") === undefined) return undefined
  const fits = (what: string, how: string) => over.length <= labelChars && laneFor(what, how) !== undefined
  const saysRoom = longestHeld(says, (words) => fits(words, over))
  if (saysRoom > 0)
    return `shorten ${quote(says)} on ${name} to ${String(saysRoom)} characters or fewer so its label fits a clear gutter, in two words or more`
  const overRoom = Math.max(
    0,
    mostThatFits(
      1,
      Math.min(over.length, labelChars),
      (length) => laneFor(twoWords, over.slice(0, length).trim()) !== undefined,
    ),
  )
  if (overRoom === over.length)
    return `shorten ${quote(says)} on ${name} to two words of ${String(twoWords.length)} characters or fewer, such as ${quote(twoWords)}, so its label fits a clear gutter`
  return overRoom > 0
    ? `shorten over ${quote(over)} on ${name} to ${String(overRoom)} characters or fewer so its label fits a clear gutter and says keeps two words`
    : undefined
}

export class NoGutter extends Error {
  readonly from: string
  readonly to: string
  readonly cards: ReadonlyMap<string, Rect>
  constructor(from: string, to: string, cards: ReadonlyMap<string, Rect>) {
    super(`there is no clear gutter for ${quote(`${from} to ${to}`)}`)
    this.from = from
    this.to = to
    this.cards = cards
  }
}

function labelSpots(
  segments: readonly Segment[],
  words: Pick<Rect, "w" | "h">,
  padding: number,
  step: number,
  tail: number,
) {
  const total = segments.reduce((sum, segment) => sum + segment.length, 0)
  let walked = 0
  return segments.flatMap(({ from, to, length, axis }, index) => {
    const offset = walked
    walked += length
    const w = words.w + padding * 2
    const h = words.h + padding * 2
    const half = (axis === "x" ? w : h) / 2
    const reserve = index === segments.length - 1 ? tail : 0
    if (length - reserve < 2 * half) return []
    const edge = padding / 2
    const room = length - reserve
    const positions = [room / 2, half + step, room - half - step, half, room - half, half + edge, room - half - edge]
    return positions
      .filter((at) => at >= half && at <= room - half)
      .flatMap((at) => {
        const share = at / length
        const x = from.x + (to.x - from.x) * share
        const y = from.y + (to.y - from.y) * share
        const labelAt = (offset + at) / total
        if (axis === "x") return [{ labelAt, carrier: index, plate: { x: x - w / 2, y: y - h / 2, w, h } }]
        return [
          { labelAt, carrier: index, beside: "left" as const, plate: { x: x - padding - w, y: y - h / 2, w, h } },
          { labelAt, carrier: index, beside: "right" as const, plate: { x: x + padding, y: y - h / 2, w, h } },
          { labelAt, carrier: index, plate: { x: x - w / 2, y: y - h / 2, w, h } },
        ]
      })
  })
}

function gutterLanes({ low, high, axis }: Gutter, step: number): Channel[] {
  const middle = (low + high) / 2
  const lanes: Channel[] = []
  for (let offset = 0; offset < (high - low) / 2; offset += step)
    for (const at of offset === 0 ? [middle] : [middle - offset, middle + offset]) {
      lanes.push({ axis, at })
    }
  return lanes
}

function endpoints(from: Rect, to: Rect, axis: Channel["axis"], step: number) {
  const cross = across(axis)
  const fromSize = sideSize(from, cross)
  const toSize = sideSize(to, cross)
  const low = Math.max(from[cross], to[cross]) + step
  const high = Math.min(from[cross] + fromSize, to[cross] + toSize) - step
  const middle = (low + high) / 2
  const aligned = [middle, middle - step, middle + step]
    .filter((at) => at >= low && at <= high)
    .map((at) => [(at - from[cross]) / fromSize, (at - to[cross]) / toSize] as const)
  return [...aligned, ...ports.flatMap((from) => ports.map((to) => [from, to] as const))]
}

function sidesOf({ axis, at }: Channel, from: Rect, to: Rect) {
  const far = (box: Rect) => at > box[axis] + sideSize(box, axis)
  const near = (box: Rect) => at < box[axis]
  const forward = far(from)
  const back = far(to)
  if ((!forward && !near(from)) || (!back && !near(to))) return undefined
  const direction =
    axis === "x"
      ? forward
        ? back
          ? "right-right"
          : "right"
        : back
          ? "left"
          : "left-left"
      : forward
        ? back
          ? "down-down"
          : "down"
        : back
          ? "up"
          : "up-up"
  return { forward, back, direction } as const
}

function findLane({
  from: fromTile,
  to: toTile,
  wholes,
  labels,
  gutters,
  obstacles,
  boxes,
  used,
  step,
  padding,
  tail,
  reach,
  kit,
}: {
  readonly from: Rect
  readonly to: Rect
  readonly wholes: { readonly from?: Whole | undefined; readonly to?: Whole | undefined }
  readonly labels: readonly string[]
  readonly gutters: readonly Gutter[]
  readonly obstacles: readonly Rect[]
  readonly boxes: readonly Rect[]
  readonly used: readonly Route[]
  readonly step: number
  readonly tail: number
  readonly reach: number
  readonly padding: number
  readonly kit: Kit
}): Route | undefined {
  const sized = labels.map((label) => ({ label, words: kit.labelSize(label) }))
  const sides = (axis: Channel["axis"]) => ({
    from: axis === "y" && wholes.from !== undefined ? wholes.from.card : fromTile,
    to: axis === "y" && wholes.to !== undefined ? wholes.to.card : toTile,
  })
  const choices = gutters
    .flatMap((gutter) => gutterLanes(gutter, step))
    .flatMap((channel) => {
      const { from, to } = sides(channel.axis)
      const ends = sidesOf(channel, from, to)
      return ends === undefined ? [] : [{ channel, ...ends }]
    })
  choices.sort((one, two) => Number(one.forward === one.back) - Number(two.forward === two.back))
  for (const { channel, forward, back, direction } of choices) {
    const { axis } = channel
    const { from, to } = sides(axis)
    const own = new Set(
      axis === "y" ? [wholes.from?.text, wholes.to?.text].filter((box): box is Rect => box !== undefined) : [],
    )
    const blocking = own.size === 0 ? obstacles : obstacles.filter((box) => !own.has(box))
    for (const [departure, landing] of endpoints(from, to, axis, step)) {
      const a = anchor(from, axis, forward, departure)
      const b = anchor(to, axis, back, landing)
      const cross = across(axis)
      if (forward === back && Math.abs(a[cross] - b[cross]) < fixedFacts.connectorTolerance) continue
      const segments = segmentsOf([a, { ...a, [axis]: channel.at }, { ...b, [axis]: channel.at }, b])
      spendBuild(segments.length * (obstacles.length + used.length * 2))
      if (segments.some((segment) => blocking.some((box) => touches(segment, box)))) continue
      if (
        used.some(({ segments: other, plate }) =>
          segments.some((segment) => touches(segment, plate) || other.some((bar) => touches(segment, stripe(bar)))),
        )
      )
        continue
      for (const { label, words } of sized) {
        const spots = labelSpots(segments, words, padding, step, tail)
        spendBuild(spots.length * (boxes.length + used.length * 2))
        const spot = spots.find(
          ({ plate, carrier }) =>
            plate.x >= 0 &&
            plate.x + plate.w <= reach &&
            boxes.every((box) => !overlaps(box, plate)) &&
            clearOfOwn(segments, plate, carrier, kit.number("{sizing.rows.textSlack}")) &&
            used.every((route) => !overlaps(route.plate, plate) && route.segments.every((bar) => !touches(bar, plate))),
        )
        if (spot !== undefined) {
          const { carrier: _, ...placed } = spot
          return {
            channel,
            direction,
            departure,
            landing,
            segments,
            label,
            ...placed,
            wholeFrom: from !== fromTile,
            wholeTo: to !== toTile,
          }
        }
      }
    }
  }
}

function laneArrow(
  name: string,
  from: string,
  to: string,
  route: Route,
  { dashed, emphasised, over }: { readonly dashed: boolean; readonly emphasised: boolean; readonly over: string },
  kit: Kit,
) {
  const { direction, label, departure, landing, channel, labelAt, segments, beside, plate } = route
  const arrow = kit.part("arrow", {
    name,
    from,
    to,
    direction,
    label,
    route: segments.length === 1 ? "straight" : "elbow",
    ...(emphasised ? { emphasis: "emphasised" } : {}),
  })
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
    throw new Error("A row link needs line geometry with two attached ends")
  const stroke = arrow.props?.stroke
  const text = arrow.props?.text
  const said = typeof text === "object" ? text.chars : ""
  const protocol = over.trim()
  const verb = protocol !== "" && said.endsWith(protocol) ? said.length - protocol.length : said.length
  const spans = [
    ...(verb > 0 ? [{ end: verb, ...(emphasised ? { bold: true, color: { var: "accent1" as const } } : {}) }] : []),
    ...(verb < said.length ? [{ end: said.length, color: { var: "text2" as const }, bold: false }] : []),
  ]
  const line = drawBlock({
    type: arrow.type,
    name,
    props: {
      ...arrow.props,
      ...(typeof stroke === "object"
        ? {
            stroke: {
              ...stroke,
              ...(dashed ? { dash: "dash" as const } : {}),
              ...(emphasised ? { weight: kit.number("{sizing.rows.litWeight}") } : {}),
            },
          }
        : {}),
      ...(typeof text === "object" ? { text: { ...text, spans } } : {}),
      geometry: {
        ...geometry,
        start: { ...geometry.start, along: departure },
        end: { ...geometry.end, along: landing },
        channels: [channel],
        labelAt,
      },
    },
  })
  if (beside === undefined || typeof text !== "object") return [line]
  const { text: _, ...bare } = line.props ?? {}
  return [
    drawBlock({ type: line.type, name, props: bare }),
    drawBlock({
      type: "shape",
      name: `${name} label`,
      props: {
        geometry: { kind: "rect" },
        box: {
          x: plate.x,
          y: plate.y,
          w: plate.w,
          h: plate.h,
          rotation: 0,
          flipH: false,
          flipV: false,
        },
        sizing: { w: "fixed", h: "fixed" },
        text: {
          ...text,
          spans,
          paras: text.paras.map((para) => ({ ...para, align: beside === "right" ? "left" : "right" })),
          alignV: "center",
          resize: "fixed",
        },
      },
    }),
  ]
}

export class LabelGutter extends Error {
  readonly from: string
  readonly to: string
  readonly cards: ReadonlyMap<string, Rect>
  readonly advise: () => string | undefined
  readonly searched: boolean
  constructor(
    from: string,
    to: string,
    cards: ReadonlyMap<string, Rect>,
    advise: () => string | undefined,
    searched: boolean,
  ) {
    super(`the label on ${quote(`${from} to ${to}`)} fits no clear gutter`)
    this.from = from
    this.to = to
    this.cards = cards
    this.advise = advise
    this.searched = searched
  }
}

export function refusedLabel(error: LabelGutter, refuse: RowsInput["refuse"]): never {
  const note = error.advise()
  if (note === undefined) throw new NoGutter(error.from, error.to, error.cards)
  try {
    return refuse("links", note)
  } catch (refusal) {
    if (refusal instanceof Error) reorderable.set(refusal, "label")
    throw refusal
  }
}

export function rowsLanes(
  {
    links,
    cardBoxes,
    wholes = new Map(),
    obstacles,
    borders,
    gutters,
    key,
    labelWidth,
    wideLabel,
    padding,
    reach = Number.POSITIVE_INFINITY,
    refuse,
    lazy = false,
  }: Pick<RowsInput, "links" | "refuse"> & {
    readonly lazy?: boolean
    readonly borders: readonly Rect[]
    readonly cardBoxes: ReadonlyMap<string, Rect>
    readonly wholes?: ReadonlyMap<string, Whole>
    readonly obstacles: readonly Rect[]
    readonly gutters: readonly Gutter[]
    readonly key: (name: string) => string
    readonly labelWidth: number
    readonly wideLabel?: number | undefined
    readonly padding: number
    readonly reach?: number
  },
  kit: Kit,
): { readonly arrows: readonly Child[]; readonly lanes: ReadonlyMap<string, readonly Channel[]> } {
  const step = kit.number("{space.200}")
  const boxes = [...cardBoxes.values(), ...obstacles]
  const used: Route[] = []
  const lanes = new Map<string, readonly Channel[]>()
  const arrows = links.flatMap(({ from: start, to: end, says = "", over, dashed = false, emphasised = false }) => {
    const from = cardBoxes.get(start)!
    const to = cardBoxes.get(end)!
    const laneFor = (what: string, how: string) =>
      findLane({
        from,
        to,
        wholes: { from: wholes.get(start), to: wholes.get(end) },
        labels: [
          ...[labelWidth, ...(wideLabel === undefined ? [] : [wideLabel]), labelWidth / 2].map((width) =>
            labelOf(what, how, width - padding * 2, kit),
          ),
          ...(what === "" || how.trim() === "" ? [] : [`${what} ${how.trim()}`]),
        ],
        gutters,
        boxes: [...boxes, ...borders],
        used,
        step,
        padding,
        tail: kit.number("{sizing.rows.tail}"),
        reach,
        kit,
        obstacles: boxes.filter((box) => box !== from && box !== to),
      })
    const held = says.trim().length <= labelChars && over.trim().length <= labelChars
    const route =
      (held ? laneFor(says.trim(), over.trim()) : undefined) ??
      (() => {
        const failed = new LabelGutter(
          start,
          end,
          cardBoxes,
          () => gutterLimit(`${start} to ${end}`, says.trim(), over.trim(), laneFor),
          held,
        )
        if (lazy) throw failed
        return refusedLabel(failed, refuse)
      })()
    used.push(route)
    const name = `${key(start)} to ${key(end)}`
    lanes.set(name, [route.channel])
    return laneArrow(
      name,
      route.wholeFrom ? wholes.get(start)!.name : key(start),
      route.wholeTo ? wholes.get(end)!.name : key(end),
      route,
      { dashed, emphasised, over },
      kit,
    )
  })
  return { arrows, lanes }
}
