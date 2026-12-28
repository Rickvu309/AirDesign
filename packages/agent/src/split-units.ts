import type { Thing } from "./split-pairs.js"

export type Unit = {
  readonly members: readonly Thing[]
  readonly x: number
  readonly y: number
  readonly beside: boolean
}

const oneLine = 0.3
const oneSize = 0.03
const mostHeld = 12
const sameStart = 0.004
const sameLook = 0.06
const inTime = 0.25
const hopsTried = 12
const leastHeld = 4
const mostGrids = 4
const mostly = 0.6
const nearlyAll = 0.75
const half = 0.5

export const isWritten = ({ sort }: Thing) => sort === "words" || sort === "picture"
export const hasLetters = ({ text }: Pick<Thing, "text">) => /\p{L}{2}/u.test(text)

export const isName = (text: string) => hasLetters({ text }) || /\d\D?\d\D?\d/u.test(text)

export function onLine({ box: a }: Thing, { box: b }: Thing): boolean {
  return Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > oneLine * Math.min(a.h, b.h)
}

const near = (a: number, b: number, off: number) => Math.abs(a - b) <= off * Math.max(Math.abs(a), Math.abs(b))

function rooted(cells: readonly Unit[]): Unit[] {
  const root = (axis: "x" | "y") => {
    const held = cells.map((cell) => cell.members.map(({ box }) => box[axis] - cell[axis]))
    const often = (off: number) => held.filter((own) => own.some((each) => Math.abs(each - off) < sameStart)).length
    return Math.min(...held.flat().filter((off) => often(off) > half * cells.length), Math.max(...held.flat()))
  }
  const [across, down] = [root("x"), root("y")]
  return cells.map((cell) => ({ ...cell, x: cell.x + across, y: cell.y + down }))
}

type Holder = readonly [holder: Thing, members: readonly Thing[]]

function ofOneSize(holders: readonly Holder[]): Holder[][] {
  const sizes: Holder[][] = []
  for (const each of holders) {
    const { w, h } = each[0].box
    const own = sizes.find(([first]) => near(first![0].box.w, w, oneSize) && near(first![0].box.h, h, oneSize))
    if (own === undefined) sizes.push([each])
    else own.push(each)
  }
  return sizes
}

function framed(things: readonly Thing[], keep: (cells: Unit[]) => void) {
  const byKey = new Map(things.map((each) => [each.key, each]))
  const held = new Map<Thing, Thing[]>()
  for (const thing of things.filter(isWritten))
    for (let at = byKey.get(thing.up); at !== undefined; at = byKey.get(at.up))
      held.set(at, [...(held.get(at) ?? []), thing])
  const holders = [...held].filter(
    ([, own]) => own.length > 1 && own.length <= mostHeld && own.some(({ sort }) => sort === "words"),
  )
  const sizes = ofOneSize(
    holders.filter(([{ sort }]) => sort === "shape").toSorted(([, a], [, b]) => a.length - b.length),
  )
  for (const like of sizes) {
    if (like.length < 2) continue
    const beside = like.some(([one]) => like.some(([other]) => one !== other && onLine(one, other)))
    const cells = like.map(([{ box }, members]) => ({ members, x: box.x, y: box.y, beside }))
    keep(rooted(cells))
  }
}

type Axis = "x" | "y"
type Hop = { readonly from: Thing; readonly to: Thing; readonly by: number }
type Beat = {
  readonly axis: Axis
  readonly step: number
  readonly own: ReadonlySet<Thing>
  readonly area: Area
  readonly worth: number
}
type Area = { readonly x: number; readonly y: number; readonly right: number; readonly bottom: number }

const sideOf = { x: "w", y: "h" } as const
const middleOf = ({ box }: Thing, axis: Axis) => box[axis] + box[sideOf[axis]] / 2

const isIn = (area: Area) => (thing: Thing) =>
  middleOf(thing, "x") > area.x &&
  middleOf(thing, "x") < area.right &&
  middleOf(thing, "y") > area.y &&
  middleOf(thing, "y") < area.bottom

const areaOf = (own: readonly Thing[]): Area => ({
  x: Math.min(...own.map(({ box }) => box.x)),
  y: Math.min(...own.map(({ box }) => box.y)),
  right: Math.max(...own.map(({ box }) => box.x + box.w)),
  bottom: Math.max(...own.map(({ box }) => box.y + box.h)),
})

const spotsOf = ({ box }: Thing, axis: Axis) => [box[axis], box[axis] + box[sideOf[axis]]]

function hopsAlong(things: readonly Thing[], axis: Axis, alike: (a: Thing, b: Thing) => boolean): Hop[] {
  const row = things.toSorted((a, b) => a.box[axis] - b.box[axis])
  return row.flatMap((from, at) => {
    const found: Hop[] = []
    for (const to of row.slice(at + 1)) {
      if (found.length === hopsTried) break
      if (!near(from.box.h, to.box.h, sameLook) || !alike(from, to)) continue
      if (axis === "y") {
        const [a, b] = [spotsOf(from, "x"), spotsOf(to, "x")]
        if (a.some((spot, side) => Math.abs(spot - b[side]!) < sameStart))
          found.push({ from, to, by: to.box.y - from.box.y })
      } else if (Math.abs(from.box.y - to.box.y) < inTime * from.box.h) {
        const [a, b] = [spotsOf(from, "x"), spotsOf(to, "x")]
        found.push({ from, to, by: b[0]! - a[0]! })
        if (Math.abs(b[1]! - a[1]! - b[0]! + a[0]!) > sameStart) found.push({ from, to, by: b[1]! - a[1]! })
      }
    }
    return found
  })
}

function beatOf(
  things: readonly Thing[],
  axis: Axis,
  hops: readonly Hop[],
  alike: (a: Thing, b: Thing) => boolean,
): Beat | undefined {
  const sorted = hops.filter(({ by }) => by > sameStart).toSorted((a, b) => a.by - b.by)
  const middles: number[] = []
  for (let [from, to] = [0, 0]; from < sorted.length; from = to) {
    while (to < sorted.length && sorted[to]!.by - sorted[from]!.by < sameStart) to += 1
    middles.push(sorted[Math.floor((from + to) / 2)]!.by)
  }
  const beats = middles.flatMap((step): Beat[] => {
    const own = new Set<Thing>()
    const held = sorted.filter(({ by }) => Math.abs(by - step) < sameStart / 2)
    for (const { from, to } of held) own.add(from).add(to)
    if (own.size < leastHeld) return []
    const goesOn = held.some(({ to }) => held.some(({ from }) => from === to))
    const same = axis === "y" || goesOn ? held.length : held.filter(({ from, to }) => alike(from, to)).length
    if (same < half * held.length) return []
    const area = areaOf([...own])
    const share = own.size / things.filter(isIn(area)).length
    return share < (axis === "y" ? mostly : nearlyAll) ? [] : [{ axis, step, own, area, worth: own.size * share }]
  })
  return beats.toSorted((a, b) => b.worth - a.worth || a.step - b.step)[0]
}

function startOf(own: Iterable<Thing>, step: number): number {
  const spans = [...own].map(({ box }) => [box.y, box.y + box.h] as const)
  const first = Math.min(...spans.map(([from]) => from))
  const turned = spans.map(([from, to]) => [(from - first) % step, ((from - first) % step) + to - from] as const)
  let [reach, widest, start] = [0, 0, 0]
  for (const [from, to] of [...turned, ...turned.map(([a, b]) => [a + step, b + step] as const)].toSorted(
    ([a], [b]) => a - b,
  )) {
    if (from - reach > widest + sameStart / 2) [widest, start] = [from - reach, from]
    reach = Math.max(reach, to)
  }
  return first + (start % step) - (start % step > sameStart ? step : 0)
}

function cellsOf(rest: readonly Thing[], beats: readonly Beat[]): { readonly cells: Unit[]; readonly inside: Thing[] } {
  const own = new Set(beats.flatMap((each) => [...each.own]))
  const stepOf = (axis: Axis) => beats.find((each) => each.axis === axis)?.step ?? Infinity
  const [stepX, stepY] = [stepOf("x"), stepOf("y")]
  const area = areaOf([...own])
  const top = stepY === Infinity ? area.y : startOf(own, stepY)
  const inside = rest.filter(isIn(area))
  const at = (from: number, step: number) => (step === Infinity ? 0 : Math.floor((from + sameStart) / step) * step)
  const held = new Map<string, Thing[]>()
  for (const each of inside) {
    const key = `${at(each.box.x - area.x, stepX)} ${at(middleOf(each, "y") - top, stepY)}`
    held.set(key, [...(held.get(key) ?? []), each])
  }
  const tall = [...held.values()].filter((members) => members.some((each) => !onLine(each, members[0]!)))
  if (held.size < 2 || tall.length <= mostly * held.size) return { cells: [], inside }
  const cells = [...held].flatMap(([key, members]): Unit[] => {
    const [across, down] = key.split(" ").map(Number)
    const whole = members.length > 1 && members.length <= mostHeld
    return whole ? [{ members, x: area.x + across!, y: top + down!, beside: stepX !== Infinity }] : []
  })
  return { cells: rooted(cells), inside }
}

function gridded(things: readonly Thing[], keep: (cells: Unit[]) => void) {
  let rest = [...things]
  const count = new Map<string, number>()
  for (const { text } of rest) count.set(text, (count.get(text) ?? 0) + 1)
  const sortOf = (thing: Thing) => (thing.sort === "picture" ? "picture" : hasLetters(thing) ? "words" : "number")
  const kind = (thing: Thing) => (sortOf(thing) === "words" && count.get(thing.text)! > 1 ? "tag" : sortOf(thing))
  const alike = (a: Thing, b: Thing) => kind(a) === kind(b)
  const beat = (own: readonly Thing[], axis: Axis) =>
    beatOf(
      own,
      axis,
      hopsAlong(own, axis, (a, b) => sortOf(a) === sortOf(b)),
      alike,
    )
  for (let turn = 0; turn < mostGrids && rest.length >= leastHeld; turn += 1) {
    const [down, across] = [beat(rest, "y"), beat(rest, "x")]
    const main = (across?.worth ?? 0) > (down?.worth ?? 0) ? across : down
    if (main === undefined) return
    const { axis, area } = main
    const end = axis === "x" ? area.right : area.bottom
    const other = beat(
      rest.filter((each) => middleOf(each, axis) > area[axis] && middleOf(each, axis) < end),
      axis === "x" ? "y" : "x",
    )
    const shared = [...(other?.own ?? [])].filter((each) => main.own.has(each)).length
    const isGrid = shared > (axis === "x" ? 0 : half * main.own.size)
    const both = other !== undefined && isGrid ? cellsOf(rest, [main, other]) : undefined
    const { cells, inside } = both !== undefined && both.cells.length > 0 ? both : cellsOf(rest, [main])
    if (cells.length > 0) keep(cells)
    const gone = new Set([...inside, ...main.own])
    rest = rest.filter((each) => !gone.has(each))
  }
}

export type Grid = readonly Unit[]

const unitBy = (grids: readonly Grid[]): ReadonlyMap<Thing, Unit> =>
  new Map(
    grids.toReversed().flatMap((cells) => cells.flatMap((unit) => unit.members.map((each) => [each, unit] as const))),
  )

function gridsIn(things: readonly Thing[]): Grid[] {
  const grids: Grid[] = []
  const keep = (cells: Grid) => void grids.push(cells)
  framed(things, keep)
  const held = unitBy(grids)
  gridded(
    things.filter((each) => isWritten(each) && !held.has(each)),
    keep,
  )
  return grids
}

export function sharedGrids(sides: readonly [readonly Thing[], readonly Thing[]], twins: ReadonlyMap<Thing, Thing>) {
  let [now, was] = sides.map(gridsIn) as [Grid[], Grid[]]
  const holds = (others: readonly Grid[]) => {
    const unitOf = unitBy(others)
    return (cells: Grid) => {
      const found = cells.flatMap(({ members }) => {
        const [first, ...own] = members.filter((each) => twins.has(each))
        return own.map((each) => {
          const [one, other] = [twins.get(first!)!, twins.get(each)!]
          const stepped = each.box.y - first!.box.y - other.box.y + one.box.y
          return unitOf.has(one) && unitOf.get(one) === unitOf.get(other) && Math.abs(stepped) < each.box.h * half
        })
      })
      return found.length > 0 && found.filter(Boolean).length >= nearlyAll * found.length
    }
  }
  for (let count = Infinity; count > now.length + was.length;) {
    count = now.length + was.length
    ;[now, was] = [now.filter(holds(was)), was.filter(holds(now))]
  }
  return [unitBy(now), unitBy(was)] as const
}
