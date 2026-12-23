import { type Asked, type Box, quoted, stop, TimelineFault } from "./timeline-input.js"
import { fitsInside, itemKey, pathKey, type Place, placeLabels } from "./timeline-labels.js"
import { type Scale, scalesOf, ticksOf } from "./timeline-scale.js"
import {
  gap,
  type Item,
  markSize,
  meetsCorners,
  middle,
  passedOver,
  type Path,
  type Slots,
  slotsOf,
} from "./timeline-slots.js"

type Places = ReadonlyMap<string, Place>
type Band = { readonly top: number; readonly h: number }
type End = { readonly layer: string; readonly side: "top" | "bottom"; readonly along: number }
type Drawn = { readonly slots: Slots; readonly places: Places; readonly scale: Scale }

const air = 16
const arrowRoom = 40
const tooLarge = "These times or this box are too large to work out. Give smaller numbers."

const rounded = (value: number) => Math.round(value * 100) / 100
const boxed = ({ x, y, w, h }: Box): Box => ({ x: rounded(x), y: rounded(y), w: rounded(w), h: rounded(h) })
const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0)

function heightOf(asked: Asked, slots: Slots, item: Item): number {
  if (item.kind === "moment") return markSize
  return Math.max(asked.bar, fitsInside(slots, item) ? item.label!.h + gap : 0)
}

function shelvesOf(places: Places, slot: number): readonly number[] {
  const heights: number[] = []
  for (const place of places.values())
    if (place.slot === slot) heights[place.shelf] = Math.max(heights[place.shelf] ?? 0, place.h)
  return Array.from(heights, (h) => h ?? 0)
}

function slotHeights(asked: Asked, slots: Slots, places: Places): ReadonlyMap<number, number> {
  const heights = new Map<number, number>()
  for (const { above, rows, below } of slots.lanes) {
    for (const zone of [above, below]) heights.set(zone, sum(shelvesOf(places, zone).map((h) => h + gap)))
    for (const row of rows) {
      const items = slots.items.filter((item) => item.row === row).map((item) => heightOf(asked, slots, item))
      heights.set(row, Math.max(markSize, ...items, ...shelvesOf(places, row)))
    }
  }
  return heights
}

const rowGap = (slots: Slots, row: number) =>
  slots.paths.some((path) => path.low === row && path.high === row + 1) ? arrowRoom : gap

function bandsOf(asked: Asked, { slots, places }: Drawn) {
  const heights = slotHeights(asked, slots, places)
  const lanes = slots.lanes.map(({ above, rows, below }) => {
    const gaps = rows.map((row, at) => (at === rows.length - 1 ? 0 : rowGap(slots, row)))
    return { above, rows, below, gaps, h: sum([above, ...rows, below].map((slot) => heights.get(slot)!)) + sum(gaps) }
  })
  const room = asked.box.h - asked.tick.h - gap
  const need = sum(lanes.map(({ h }) => h + 2 * air))
  if (need > room)
    stop(
      "box",
      `The lanes need ${String(Math.ceil(need + asked.tick.h + gap))} px of height and box has ${String(Math.floor(asked.box.h))}. Give more height, fewer or shorter labels, or a smaller bar.`,
    )
  const pad = air + (room - need) / lanes.length / 2
  const bands = new Map<number, Band>()
  const boxes: Box[] = []
  let y = asked.box.y
  for (const { above, rows, below, gaps, h } of lanes) {
    boxes.push({ x: asked.box.x, y, w: asked.box.w, h: h + 2 * pad })
    let top = y + pad
    for (const [slot, after] of [[above, 0], ...rows.map((row, at) => [row, gaps[at]!]), [below, 0]] as const) {
      bands.set(slot!, { top, h: heights.get(slot!)! })
      top += heights.get(slot!)! + after!
    }
    y += h + 2 * pad
  }
  return { bands, boxes }
}

function labelBox({ slots, places }: Drawn, bands: ReadonlyMap<number, Band>, place: Place): Box {
  const { top, h } = bands.get(place.slot)!
  const { x, w } = place
  if (!slots.lanes.some(({ above, below }) => place.slot === above || place.slot === below))
    return { x, y: top + (h - place.h) / 2, w, h: place.h }
  const before = sum(
    shelvesOf(places, place.slot)
      .slice(0, place.shelf)
      .map((each) => each + gap),
  )
  const above = slots.lanes.some((lane) => lane.above === place.slot)
  return { x, y: above ? top + h - gap - before - place.h : top + gap + before, w, h: place.h }
}

function boxOfItem(asked: Asked, { slots }: Drawn, bands: ReadonlyMap<number, Band>, item: Item): Box {
  const { top, h: room } = bands.get(item.row)!
  const h = heightOf(asked, slots, item)
  return { x: item.left, y: top + (room - h) / 2, w: item.right - item.left, h }
}

const along = (x: number, left: number, w: number) => Math.round(Math.min(1, Math.max(0, (x - left) / w)) * 1e6) / 1e6
const endAt = (item: Item, x: number, side: End["side"]): End => ({
  layer: item.id,
  side,
  along: along(x, item.left, item.right - item.left),
})

function lineOf({ x, from, to }: Path) {
  const down = from.row < to.row
  return {
    from: endAt(from, x, down ? "bottom" : "top"),
    to: endAt(to, x, down ? "top" : "bottom"),
    route: "straight" as const,
  }
}

function itemAnswer(asked: Asked, drawn: Drawn, bands: ReadonlyMap<number, Band>, item: Item) {
  const box = boxed(boxOfItem(asked, drawn, bands, item))
  const place = drawn.places.get(itemKey(item.id))
  if (fitsInside(drawn.slots, item)) {
    const { w, h } = item.label!
    const words = { x: middle(item) - w / 2, y: box.y + (box.h - h) / 2, w, h }
    return { id: item.id, box, label: boxed(words), inside: true as const }
  }
  if (place === undefined) return { id: item.id, box }
  const label = boxed(labelBox(drawn, bands, place))
  if (place.stem === undefined) return { id: item.id, box, label }
  const above = label.y < box.y
  const side = above ? ("bottom" as const) : ("top" as const)
  const share = along(place.stem, place.x, place.w)
  const to =
    item.label?.id === undefined
      ? { x: rounded(place.stem), y: above ? rounded(label.y + label.h) : label.y }
      : { layer: item.label.id, side, along: share }
  const leader = { from: endAt(item, middle(item), above ? "top" : "bottom"), to, route: "straight" as const }
  return { id: item.id, box, label, leader }
}

function notesOf(slots: Slots): readonly string[] {
  return slots.paths.flatMap((path) => {
    const over = passedOver(slots, path)
    const message = `The message from "${path.from.id}" to "${path.to.id}" at ${String(path.at)}`
    return [
      ...(over.length === 0
        ? []
        : [`${message} passes over ${quoted(over)}. Reorder the lanes so it does not, or send the line to the back.`]),
      ...(meetsCorners(path)
        ? [`${message} joins two bars at their corners. Add a moment there and send it from the moment.`]
        : []),
    ]
  })
}

function answerOf(asked: Asked, drawn: Drawn) {
  const { slots, scale, places } = drawn
  const { bands, boxes } = bandsOf(asked, drawn)
  const items = slots.items.map((item) => itemAnswer(asked, drawn, bands, item))
  const axis = asked.box.y + asked.box.h - asked.tick.h
  const large = scale.pieces.filter((piece) => piece.large)
  return {
    lanes: asked.lanes.map((name, at) => {
      const first = bands.get(slots.lanes[at]!.rows[0]!)!
      return { name, box: boxed(boxes[at]!), y: rounded(first.top + first.h / 2) }
    }),
    spans: items.slice(0, asked.spans.length),
    moments: items.slice(asked.spans.length),
    messages: slots.paths.map((path, at) => {
      const place = places.get(pathKey(at))
      return { line: lineOf(path), ...(place === undefined ? {} : { label: boxed(labelBox(drawn, bands, place)) }) }
    }),
    ticks: ticksOf(scale, asked.ticks, asked.tick.w).map((at) => {
      const x = scale.x(at)
      return { at, x: rounded(x), label: boxed({ x: x - asked.tick.w / 2, y: axis, ...asked.tick }) }
    }),
    ...(large.length === 0
      ? {}
      : {
          zoom: {
            times: scale.times,
            boxes: large.map(({ from, to, x, perUnit }) =>
              boxed({ x, y: asked.box.y, w: (to - from) * perUnit, h: asked.box.h - asked.tick.h - gap }),
            ),
          },
        }),
    notes: notesOf(slots),
  }
}

const finite = (value: unknown): boolean =>
  typeof value === "number"
    ? Number.isFinite(value)
    : typeof value !== "object" || value === null || Object.values(value).every(finite)

export type Timeline = ReturnType<typeof answerOf>

type Found = { readonly cost: number; readonly answer?: Timeline; readonly fault?: TimelineFault }

function drawnAt(asked: Asked, scale: Scale, limit: number): Found | undefined {
  const bounds = { left: asked.box.x + gap, right: asked.box.x + asked.box.w - gap }
  let tall: Found | undefined
  try {
    const slots = slotsOf(asked, scale)
    for (const { places, cost } of placeLabels(slots, bounds, limit))
      try {
        return { cost, answer: answerOf(asked, { slots, scale, places }) }
      } catch (thrown) {
        if (!(thrown instanceof TimelineFault)) throw thrown
        tall ??= { cost, fault: thrown }
      }
  } catch (thrown) {
    if (!(thrown instanceof TimelineFault)) throw thrown
    return { cost: Number.POSITIVE_INFINITY, fault: thrown }
  }
  return tall
}

export function layTimeline(asked: Asked): Timeline {
  let answer: Timeline | undefined
  let limit = Number.POSITIVE_INFINITY
  let fault: Found | undefined
  for (const scale of scalesOf(asked)) {
    const found = drawnAt(asked, scale, limit)
    if (found?.answer !== undefined) {
      if (found.cost < limit) answer = found.answer
      limit = Math.min(limit, found.cost)
    } else if (found !== undefined && (fault === undefined || found.cost <= fault.cost)) fault = found
  }
  if (answer !== undefined && finite(answer)) return answer
  throw fault?.fault ?? new TimelineFault("box", tooLarge)
}
