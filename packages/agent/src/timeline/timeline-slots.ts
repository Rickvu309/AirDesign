import { type Asked, type Label, type Message, stop } from "./timeline-input.js"
import type { Scale } from "./timeline-scale.js"

export const markSize = 16
export const gap = 8
const leastSpan = 4
const leastApart = 14
const landing = 1.5

export type Item = {
  readonly id: string
  readonly kind: "span" | "moment"
  readonly when: string
  readonly row: number
  readonly lane: number
  readonly left: number
  readonly right: number
  readonly label?: Label
}
export type Path = {
  readonly at: number
  readonly x: number
  readonly from: Item
  readonly to: Item
  readonly low: number
  readonly high: number
  readonly label?: Label
}
export type LaneSlots = { readonly above: number; readonly rows: readonly number[]; readonly below: number }
export type Slots = {
  readonly items: readonly Item[]
  readonly paths: readonly Path[]
  readonly lanes: readonly LaneSlots[]
}

export const middle = ({ left, right }: Item) => (left + right) / 2

const crowdedAdvice = "Enlarge that stretch with zoom, or draw them as one."

function rowsOf(asked: Asked, lane: string) {
  const ends: number[] = []
  const rows = new Map<string, number>()
  const spans = asked.spans.filter((span) => span.lane === lane).toSorted((a, b) => a.from - b.from)
  for (const { id, from, to } of spans) {
    const free = ends.findIndex((end) => end <= from)
    const row = free === -1 ? ends.length : free
    ends[row] = to
    rows.set(id, row)
  }
  for (const { id, at } of asked.moments.filter((moment) => moment.lane === lane)) {
    const under = spans.find(({ from, to }) => from <= at && at <= to)
    rows.set(id, under === undefined ? 0 : rows.get(under.id)!)
  }
  return { rows, count: Math.max(1, ends.length) }
}

function landingAt(asked: Asked, spans: readonly Item[], scale: Scale, at: number): number {
  const ends = new Set(asked.messages.filter((message) => message.at === at).flatMap(({ from, to }) => [from, to]))
  const held = spans.filter(({ id }) => ends.has(id))
  const x = scale.x(at)
  const left = Math.max(x, ...held.map((span) => span.left + landing))
  const right = Math.min(x, ...held.map((span) => span.right - landing))
  return left > x && right < x ? x : left > x ? left : right
}

function itemsOf(asked: Asked, scale: Scale) {
  const lanes: LaneSlots[] = []
  const places = new Map<string, { readonly row: number; readonly lane: number }>()
  let next = 0
  for (const [lane, name] of asked.lanes.entries()) {
    const { rows, count } = rowsOf(asked, name)
    const first = next + 1
    for (const [id, row] of rows) places.set(id, { row: first + row, lane })
    lanes.push({ above: next, rows: Array.from({ length: count }, (_, at) => first + at), below: first + count })
    next = first + count + 1
  }
  const spans = asked.spans.map(({ id, from, to, label }): Item => {
    const [left, right] = [scale.x(from), scale.x(to)]
    if (right - left < leastSpan)
      stop(
        "spans",
        `"${id}" at ${String(from)} to ${String(to)} would be under ${String(leastSpan)} px wide. Enlarge that stretch with zoom, or give a moment.`,
      )
    return {
      id,
      kind: "span",
      when: `${String(from)} to ${String(to)}`,
      ...places.get(id)!,
      left,
      right,
      ...(label === undefined ? {} : { label }),
    }
  })
  const moments = asked.moments.map(({ id, at, label }): Item => {
    const x = landingAt(asked, spans, scale, at)
    const sides = { left: x - markSize / 2, right: x + markSize / 2 }
    return {
      id,
      kind: "moment",
      when: String(at),
      ...places.get(id)!,
      ...sides,
      ...(label === undefined ? {} : { label }),
    }
  })
  for (const [at, one] of moments.entries()) {
    const near = moments.slice(at + 1).find((two) => two.row === one.row && Math.abs(two.left - one.left) < markSize)
    if (near !== undefined)
      stop("moments", `"${one.id}" at ${one.when} and "${near.id}" at ${near.when} would touch. ${crowdedAdvice}`)
  }
  return { lanes, items: [...spans, ...moments] }
}

function endOf(asked: Asked, items: readonly Item[], { at }: Message, id: string, field: string): Item {
  const item = items.find((each) => each.id === id) ?? stop(field, `No span or moment has the id "${id}".`)
  const span = asked.spans.find((each) => each.id === id)
  const moment = asked.moments.find((each) => each.id === id)
  const [from, to] = span === undefined ? [moment!.at, moment!.at] : [span.from, span.to]
  if (at < from || at > to)
    stop(
      field,
      `The message is at ${String(at)}, but "${id}" is at ${item.when}. Give a time both ends hold, or add a moment.`,
    )
  return item
}

export const inside = ({ low, high }: Path, slot: number) => low < slot && slot < high

const shared = (one: Path, two: Path) =>
  one.x === two.x &&
  (one.from.id === two.from.id || one.to.id === two.to.id) &&
  one.from.row < one.to.row === two.from.row < two.to.row

export function slotsOf(asked: Asked, scale: Scale): Slots {
  const { lanes, items } = itemsOf(asked, scale)
  const paths = asked.messages.map((message, at): Path => {
    const field = `messages[${String(at)}]`
    const from = endOf(asked, items, message, message.from, `${field}.from`)
    const to = endOf(asked, items, message, message.to, `${field}.to`)
    if (from.row === to.row)
      stop(field, `"${from.id}" and "${to.id}" are side by side in one lane. Give one another lane.`)
    return {
      at: message.at,
      x: landingAt(
        asked,
        items.filter(({ kind }) => kind === "span"),
        scale,
        message.at,
      ),
      from,
      to,
      low: Math.min(from.row, to.row),
      high: Math.max(from.row, to.row),
      ...(message.label === undefined ? {} : { label: message.label }),
    }
  })
  for (const [at, one] of paths.entries()) {
    const near = paths.findIndex(
      (two, other) =>
        other > at &&
        Math.abs(two.x - one.x) < leastApart &&
        two.low < one.high &&
        one.low < two.high &&
        !shared(one, two),
    )
    if (near !== -1)
      stop(
        `messages[${String(near)}]`,
        `It would run over the message from "${one.from.id}" to "${one.to.id}" at ${String(one.at)}. Set their times further apart, or enlarge that stretch with zoom.`,
      )
  }
  return { items, paths, lanes }
}

export const passedOver = ({ items }: Slots, path: Path) =>
  items.filter((item) => inside(path, item.row) && item.left < path.x && path.x < item.right).map(({ id }) => id)

export const meetsCorners = ({ x, from, to }: Path) =>
  from.kind === "span" && to.kind === "span" && [from, to].some(({ left, right }) => x === left || x === right)
