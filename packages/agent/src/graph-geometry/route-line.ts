import { type GraphLine, type Point, type Rect, type Size, flipped, inside, overlaps, room } from "./graph-shape.js"
import {
  type Around,
  type Route,
  type Scene,
  type Side,
  type View,
  flat,
  legsOf,
  meeting,
  titleClear,
} from "./line-scene.js"

export const price = {
  length: 0.15,
  bend: 30,
  port: 60,
  cross: 150,
  foreign: 500,
  leave: 250,
  lane: 0.04,
  upright: 14,
  off: 10,
  close: 12,
}
const labelPad = 4
const least = 10
const tries = { ports: 10, lanes: 14 }

export type Drawn = readonly (Route | undefined)[]
export type Loose = { readonly labels?: boolean; readonly lines?: boolean }
export type Tally = { work: number; readonly most: number }
export const spent = (tally: Tally) => tally.work > tally.most

type Way = Side
type Found = Omit<Route, "legs">
type Port = {
  readonly y: number
  readonly costs: { left?: number; right?: number }
  readonly rays: { left?: number; right?: number }
}

const turnedSide: Readonly<Record<Side, Side>> = { top: "left", left: "top", bottom: "right", right: "bottom" }
const straddles = (label: Rect, { rect }: Around) => overlaps(label, rect, 2) && !inside(label, rect)

const onSide = (at: number, from: number, size: number) => {
  const inset = Math.min(room.line, size / 4)
  return at >= from + inset && at <= from + size - inset
}

function portsOn(from: number, size: number, extra: readonly number[]): readonly Port[] {
  const kept: Port[] = []
  for (const y of [1 / 2, 1 / 3, 2 / 3, 1 / 4, 3 / 4].map((share) => from + size * share).concat(extra)) {
    if (kept.length === tries.ports) break
    if (onSide(y, from, size) && kept.every((port) => Math.abs(port.y - y) > 1)) kept.push({ y, costs: {}, rays: {} })
  }
  return kept
}

function lanesIn(low: number, high: number, best: readonly number[], beside: readonly number[]): readonly number[] {
  const kept: number[] = []
  const near = beside
    .filter((at) => at >= low && at <= high)
    .toSorted((one, two) => Math.abs(one - best[0]!) - Math.abs(two - best[0]!))
  for (const each of [...best, ...near]) {
    if (kept.length === tries.lanes) break
    const lane = Math.round(each)
    if (lane >= low && lane <= high && kept.every((held) => Math.abs(held - lane) > 3)) kept.push(lane)
  }
  return kept
}

type Ask = {
  readonly view: View
  readonly line: GraphLine
  readonly ends: readonly [Rect, Rect]
  readonly legs: readonly Rect[]
  readonly plates: readonly Rect[]
  readonly plate: Size | undefined
  readonly shared: ReadonlySet<string>
  readonly foreign: ReadonlySet<string>
  readonly slot: (end: 0 | 1, side: Way, share: number) => number
  readonly degrees: readonly [number, number]
  readonly levelCost: number
  readonly uprightCost: number
  readonly most: number
  readonly tally: Tally
}

function search(ask: Ask): Found | undefined {
  const { view, line, legs, plates, tally } = ask
  const { bounds, blocks, groups } = view
  const [a, b] = ask.ends
  const shared = groups.filter(({ id }) => ask.shared.has(id))
  const foreign = groups.filter(({ id }) => ask.foreign.has(id))
  const [right, far] = [a.x + a.w, b.x + b.w]
  let best: Found | undefined
  let most = ask.most

  const run = (level: boolean, at: number, start: number, own: string, other = ""): readonly [number, number] => {
    tally.work += blocks.length + plates.length + legs.length + groups.length
    const [low, size] = level ? [bounds.x, bounds.w] : [bounds.y, bounds.h]
    const edge = level ? bounds.y : bounds.x
    if (at < edge || at > edge + (level ? bounds.h : bounds.w)) return [start, start]
    let [from, to] = [low, low + size]
    const meet = (rect: Rect, clear: number) => {
      const side = level ? rect.y : rect.x
      if (at <= side - clear || at >= side + (level ? rect.h : rect.w) + clear) return
      const near = (level ? rect.x : rect.y) - clear
      const end = near + (level ? rect.w : rect.h) + 2 * clear
      if (end <= start) from = Math.max(from, end)
      else if (near >= start) to = Math.min(to, near)
      else from = to = start
    }
    for (const block of blocks) if (block.id !== own && block.id !== other) meet(block.rect, block.clear)
    for (const plate of plates) meet(plate, titleClear)
    for (const leg of legs) if (flat(leg) === level) meet(leg, room.line)
    for (const { rect } of groups) {
      const side = level ? rect.y : rect.x
      if (Math.min(Math.abs(at - side), Math.abs(at - side - (level ? rect.h : rect.w))) >= room.label) continue
      const near = level ? rect.x : rect.y
      const end = near + (level ? rect.w : rect.h)
      if (end <= start) from = Math.max(from, end)
      else if (near >= start) to = Math.min(to, near)
      else from = to = start
    }
    return [from, to]
  }

  const rayOf = (end: 0 | 1, port: Port, way: "left" | "right") => {
    const rect = ask.ends[end]
    const start = way === "right" ? rect.x + rect.w : rect.x
    return (port.rays[way] ??= run(true, port.y, start, end === 0 ? line.from : line.to)[way === "right" ? 1 : 0])
  }
  const reaches = (end: 0 | 1, port: Port, way: "left" | "right", x: number) =>
    way === "right" ? rayOf(end, port, way) >= x : rayOf(end, port, way) <= x
  const costAt = (end: 0 | 1, port: Port, way: "left" | "right") =>
    (port.costs[way] ??= ask.slot(end, way, (port.y - ask.ends[end].y) / ask.ends[end].h))

  const lands = (rect: Rect, own: readonly Rect[]) => {
    tally.work += blocks.length + plates.length + legs.length
    return (
      inside(rect, bounds) &&
      !blocks.some((block) => overlaps(rect, block.rect, room.label)) &&
      !plates.some((plate) => overlaps(rect, plate, titleClear)) &&
      !legs.some((leg) => overlaps(rect, leg, titleClear)) &&
      own.filter((leg) => overlaps(rect, leg)).length <= 1 &&
      !groups.some((group) => straddles(rect, group)) &&
      !foreign.some((group) => overlaps(rect, group.rect))
    )
  }

  const labelled = (points: readonly Point[], own: readonly Rect[], cost: number) => {
    const plate = ask.plate
    if (plate === undefined) return { cost }
    const total = own.reduce((sum, { w, h }) => sum + w + h, 0)
    let found: Pick<Route, "label" | "labelAt" | "cost"> | undefined
    let walked = 0
    for (const [leg, rect] of own.entries()) {
      const [start, end] = [points[leg]!, points[leg + 1]!]
      const length = rect.w + rect.h
      const half = (flat(rect) ? plate.w : plate.h) / 2
      const low = (leg === 0 ? room.head : room.label) + half
      const high = length - (leg === own.length - 1 ? room.head : room.label) - half
      for (const share of low > high ? [] : [0.5, 0.25, 0.75, 0, 1]) {
        const next = cost + (flat(rect) ? ask.levelCost : ask.uprightCost) + (share === 0.5 ? 0 : price.off)
        if (next >= (found?.cost ?? most)) continue
        const reach = low + (high - low) * share
        const x = start.x + ((end.x - start.x) * reach) / length
        const y = start.y + ((end.y - start.y) * reach) / length
        const label = { x: x - plate.w / 2, y: y - plate.h / 2, ...plate }
        if (lands(label, own)) found = { label, labelAt: (walked + reach) / total, cost: next }
      }
      walked += length
    }
    return found
  }

  const take = (points: readonly Point[], sides: readonly [Way, Way], given: number, lane?: number) => {
    let cost = given
    const own = legsOf(points)
    tally.work += own.length * (legs.length + blocks.length)
    for (const rect of own)
      for (const leg of legs) {
        const met = meeting(rect, leg)
        if (met === "touch") return
        if (met === "cross") cost += price.cross
      }
    if (cost >= most) return
    for (const { id, rect } of blocks)
      if (id !== line.from && id !== line.to && own.some((leg) => overlaps(leg, rect, 2 * room.line)))
        cost += price.close
    for (const { rect } of shared) if (!own.every((leg) => inside(leg, rect))) cost += price.leave
    for (const { rect } of foreign) if (own.some((leg) => overlaps(leg, rect))) cost += price.foreign
    if (cost >= most) return
    const placed = labelled(points, own, cost)
    if (placed === undefined || placed.cost >= most) return
    const shareOf = (rect: Rect, side: Way, at: Point) =>
      side === "left" || side === "right" ? (at.y - rect.y) / rect.h : (at.x - rect.x) / rect.w
    const along = [shareOf(a, sides[0], points[0]!), shareOf(b, sides[1], points.at(-1)!)] as const
    best = { points, sides, along, ...(lane === undefined ? {} : { lane }), ...placed }
    most = placed.cost
  }

  const middle = (Math.max(a.y, b.y) + Math.min(a.y + a.h, b.y + b.h)) / 2
  const slots = ask.ends.flatMap((rect, end) =>
    Array.from(
      { length: Math.min(ask.degrees[end]!, 6) },
      (_, at) => rect.y + (rect.h * (at + 1)) / (ask.degrees[end]! + 1),
    ),
  )
  const levels = [...slots, ...blocks.flatMap(({ rect }) => [rect.y - room.lanes, rect.y + rect.h + room.lanes])]
  const beside = [
    ...blocks.flatMap(({ rect }) => [rect.x - room.lanes, rect.x + rect.w + room.lanes]),
    ...legs.flatMap((leg) => (leg.w === 0 ? [leg.x - room.lanes, leg.x + room.lanes] : [])),
  ]
  const fromPorts = portsOn(a.y, a.h, [b.y + b.h / 2, middle, ...levels])
  const toPorts = portsOn(b.y, b.h, [a.y + a.h / 2, middle, ...levels])

  for (const way of ["right", "left"] as const) {
    const back = way === "right" ? "left" : "right"
    const [out, into] = way === "right" ? [right, b.x] : [a.x, far]
    const gap = way === "right" ? into - out : out - into
    if (gap < room.turn) continue
    for (const { y } of [...fromPorts, ...toPorts]) {
      if (!onSide(y, a.y, a.h) || !onSide(y, b.y, b.h)) continue
      const cost = gap * price.length + ask.slot(0, way, (y - a.y) / a.h) + ask.slot(1, back, (y - b.y) / b.h)
      if (cost >= most) continue
      const [low, high] = run(true, y, out, line.from, line.to)
      if (way === "right" ? high >= into : low <= into)
        take(
          [
            { x: out, y },
            { x: into, y },
          ],
          [way, back],
          cost,
        )
    }
  }
  if (line.path) return best

  const around = (way: "left" | "right", back: "left" | "right", lane: number, bends: number, off: number) => {
    const out = way === "right" ? right : a.x
    const into = back === "right" ? far : b.x
    const reach = (Math.abs(lane - out) + Math.abs(lane - into)) * price.length + bends * price.bend + off * price.lane
    if (reach >= most) return
    const ends = toPorts.filter((port) => reaches(1, port, back, lane))
    if (ends.length === 0) return
    for (const port of fromPorts) {
      const start = reach + costAt(0, port, way)
      if (start >= most || !reaches(0, port, way, lane)) continue
      const [low, high] = run(false, lane, port.y, "-")
      for (const end of ends) {
        const cost = start + costAt(1, end, back) + Math.abs(port.y - end.y) * price.length
        if (cost >= most || end.y < low || end.y > high || Math.abs(port.y - end.y) < least) continue
        const points = [
          { x: out, y: port.y },
          { x: lane, y: port.y },
          { x: lane, y: end.y },
          { x: into, y: end.y },
        ]
        take(points, [way, back], cost, lane)
      }
    }
  }

  const drops = portsOn(b.x, b.w, [a.x + a.w / 2]).map(({ y: x }) => x)
  for (const side of ["top", "bottom"] as const)
    for (const x of drops) {
      const way = x - right >= room.turn ? "right" : a.x - x >= room.turn ? "left" : undefined
      if (way === undefined) continue
      const [out, into] = [way === "right" ? right : a.x, side === "top" ? b.y : b.y + b.h]
      const arrive = Math.abs(x - out) * price.length + 1.2 * price.bend + ask.slot(1, side, (x - b.x) / b.w)
      if (arrive >= most) continue
      const [low, high] = run(false, x, into, line.to)
      for (const port of fromPorts) {
        if (side === "top" ? into - port.y < room.turn || port.y < low : port.y - into < room.turn || port.y > high)
          continue
        const cost = arrive + Math.abs(into - port.y) * price.length + costAt(0, port, way)
        if (cost >= most || !reaches(0, port, way, x)) continue
        const points = [
          { x: out, y: port.y },
          { x, y: port.y },
          { x, y: into },
        ]
        take(points, [way, side], cost)
      }
    }

  for (const way of ["right", "left"] as const) {
    const [low, high] = way === "right" ? [right + room.turn, b.x - room.turn] : [far + room.turn, a.x - room.turn]
    const centre = (low + high) / 2
    for (const lane of lanesIn(low, high, [centre, low, high, (low + centre) / 2, (centre + high) / 2], beside))
      around(way, way === "right" ? "left" : "right", lane, 2, Math.abs(lane - centre))
  }
  for (const way of ["right", "left"] as const) {
    const edge = way === "right" ? Math.max(right, far) + room.turn : Math.min(a.x, b.x) - room.turn
    const end = way === "right" ? bounds.x + bounds.w - labelPad : bounds.x + labelPad
    const steps = [0, 1, 2, 3].map((step) => edge + (way === "right" ? 1 : -1) * step * room.lanes)
    const [low, high] = way === "right" ? [edge, end] : [end, edge]
    for (const lane of lanesIn(low, high, steps, beside)) around(way, way, lane, 2.5, 0)
  }
  return best
}

export function routeLine(
  scene: Scene,
  lines: readonly GraphLine[],
  drawn: Drawn,
  at: number,
  tally: Tally,
  loose: Loose = {},
): Route | undefined {
  const line = lines[at]!
  const others = drawn.flatMap((route, other) =>
    route === undefined || other === at || loose.lines === true ? [] : [{ route, line: lines[other]! }],
  )
  const legs = others.flatMap(({ route }) => route.legs)
  const plates = others.flatMap(({ route }) => (route.label === undefined ? [] : [route.label]))
  const label = loose.labels === true ? undefined : line.label
  const [held, holding] = [scene.holders.get(line.from)!, scene.holders.get(line.to)!]
  const home = new Set([line.from, line.to, ...held, ...holding])
  const pairs = [line.from, line.to].toSorted().join(" ")
  const pair = lines.flatMap(({ from, to }, index) => ([from, to].toSorted().join(" ") === pairs ? [index] : []))
  const twin = (pair.indexOf(at) + 1) / (pair.length + 1)
  const used = new Map<Side, readonly number[]>()
  const takenOn = (end: 0 | 1, side: Side) => {
    const id = end === 0 ? line.from : line.to
    return others.flatMap(({ route, line: other }) => [
      ...(other.from === id && route.sides[0] === side ? [route.along[0]] : []),
      ...(other.to === id && route.sides[1] === side ? [route.along[1]] : []),
    ])
  }
  const usedBy = [used, new Map<Side, readonly number[]>()] as const
  const slotOf = (end: 0 | 1, side: Side, share: number) => {
    const known = usedBy[end].get(side) ?? takenOn(end, side)
    usedBy[end].set(side, known)
    const slot = line.path
      ? 1 / 2
      : pair.length > 1
        ? twin
        : (known.filter((each) => each < share).length + 1) / (known.length + 2)
    return Math.abs(share - slot) * price.port
  }
  const degreeOf = (id: string) => others.filter(({ line: other }) => other.from === id || other.to === id).length + 1
  const size = label && { w: label.w + 2 * labelPad, h: label.h + 2 * labelPad }
  const ends = [scene.places.get(line.from)!, scene.places.get(line.to)!] as const
  const ask = {
    line,
    shared: new Set(held.filter((id) => holding.includes(id))),
    foreign: new Set(scene.views[0].groups.map(({ id }) => id).filter((id) => !home.has(id))),
    degrees: [degreeOf(line.from), degreeOf(line.to)] as const,
    tally,
  }
  const level = search({
    ...ask,
    view: scene.views[0],
    ends,
    legs,
    plates,
    plate: size,
    slot: slotOf,
    levelCost: 0,
    uprightCost: price.upright,
    most: Infinity,
  })
  const upright = search({
    ...ask,
    view: scene.views[1],
    ends: [flipped(ends[0]), flipped(ends[1])],
    legs: legs.map(flipped),
    plates: plates.map(flipped),
    plate: size && { w: size.h, h: size.w },
    slot: (end, side, share) => slotOf(end, turnedSide[side], share),
    levelCost: price.upright,
    uprightCost: 0,
    most: level?.cost ?? Infinity,
  })
  if (upright === undefined) return level && { ...level, legs: legsOf(level.points) }
  const points = upright.points.map(({ x, y }) => ({ x: y, y: x }))
  return {
    ...upright,
    points,
    sides: [turnedSide[upright.sides[0]], turnedSide[upright.sides[1]]],
    ...(upright.label === undefined ? {} : { label: flipped(upright.label) }),
    legs: legsOf(points),
  }
}
