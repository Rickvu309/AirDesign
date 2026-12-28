import type { SplitPart } from "./deck-host.js"
import { privateIn } from "./recording-told.js"
import { cutRows, insideOf, messageOver, statusBar } from "./split-phone.js"

export type SplitGroup = Pick<SplitPart, "id" | "parent" | "name" | "box"> & {
  readonly kind: "group"
  readonly role: "row" | "group" | "status" | "message"
}
export type SplitLayer = SplitPart | SplitGroup

type Spot = readonly [number, number]
type Side = "x" | "y"
type Item = { readonly part: SplitPart; readonly from: Readonly<Record<Side, number>>; readonly to: Item["from"] }
type Band = readonly Item[]
type Run = { readonly bands: readonly Band[]; readonly way: Side; readonly cells?: boolean }

const thin = 3
const leastBands = 3
const leastItems = 2
const steady = 1.7
const mostShared = 0.65
const leastShared = 0.5
const near = 3
const nearShare = 0.2
const sameSize = 0.15
const sameColour = 30
const [cornerWide, cornerNear] = [1.6, 6]
const longName = 32
const gutter = 12
const deepest = 8
const lookedAt = 3
const evenBy = 0.12
const tallShare = 0.75
const clearer = 1.15
const [wallShare, wallTimes] = [0.85, 3]

const itemOf = (part: SplitPart): Item => {
  const { x, y, w, h } = part.box
  return { part, from: { x, y }, to: { x: x + w, y: y + h } }
}
const isLine = ({ part: { box, ...part } }: Item) =>
  (part.kind === "picture" && part.role === "line") || (part.kind !== "words" && Math.min(box.w, box.h) <= thin)

function bandsOf(items: readonly Item[], way: Side, gap: number): Item[][] {
  const bands: Item[][] = []
  let end = -Infinity
  for (const item of items.toSorted((a, b) => a.from[way] - b.from[way])) {
    if (bands.length === 0 || item.from[way] - end > gap) bands.push([item])
    else bands.at(-1)!.push(item)
    end = Math.max(end, item.to[way])
  }
  return bands
}

function gapsIn(items: readonly Item[], way: Side): number[] {
  const bands = bandsOf(items, way, 0)
  const gaps = bands.slice(1).map((band, at) => fromOf(band, way) - toOf(bands[at]!, way))
  return [0, ...new Set(gaps.toSorted((a, b) => a - b))]
}

const fromOf = (band: Band, way: Side) => Math.min(...band.map(({ from }) => from[way]))
const toOf = (band: Band, way: Side) => Math.max(...band.map(({ to }) => to[way]))
const longOf = (band: Band, way: Side) => toOf(band, way) - fromOf(band, way)

const classOf = (part: SplitPart) =>
  part.kind === "words" || (part.kind === "picture" && part.role === "words") ? "words" : part.kind

function matches(a: Item, b: Item, across: Side): boolean {
  if (classOf(a.part) !== classOf(b.part)) return false
  if (a.part.kind === "words" && b.part.kind === "words" && Math.abs(a.part.size / b.part.size - 1) > sameSize)
    return false
  const by = Math.max(near, nearShare * Math.min(a.part.box.h, b.part.box.h))
  const [from, to] = [a.from[across] - b.from[across], a.to[across] - b.to[across]]
  return [from, to, (from + to) / 2].some((off) => Math.abs(off) <= by)
}

const ofOneSize = (a: Band, b: Band) => {
  const [one, other] = [longOf(a, "y"), longOf(b, "y")]
  return Math.max(one, other) <= steady * Math.min(one, other)
}

function alike(a: Band, b: Band, way: Side): boolean {
  const across = way === "y" ? "x" : "y"
  const free = [...b]
  let shared = 0
  for (const item of a) {
    const at = free.findIndex((each) => matches(item, each, across))
    if (at < 0) continue
    free.splice(at, 1)
    shared += 1
  }
  return shared >= mostShared * Math.min(a.length, b.length) && shared >= leastShared * Math.max(a.length, b.length)
}

const steadyBy = (one: number, other: number) => Math.abs(one - other) <= Math.max(near, evenBy * Math.max(one, other))

function joins(run: readonly Band[], band: Band, way: Side): boolean {
  const last = run.at(-1)
  if (last === undefined || (way === "y" && !run.every((each) => ofOneSize(each, band)))) return false
  const known = run.slice(-lookedAt).some((each) => alike(each, band, way))
  const before = run.at(-2)
  if (before === undefined) return known
  const [first, second] = [fromOf(last, way) - fromOf(before, way), fromOf(band, way) - fromOf(last, way)]
  const pitched = steadyBy(first, second)
  const spaced = steadyBy(first - longOf(before, way), second - longOf(last, way))
  const middle = (own: Band) => (fromOf(own, way) + toOf(own, way)) / 2
  const centred = steadyBy(middle(last) - middle(before), middle(band) - middle(last))
  const across = way === "y" ? "x" : "y"
  const like = () =>
    steadyBy(longOf(last, way), longOf(band, way)) &&
    band.some((item) => last.some((each) => matches(item, each, across)))
  const listed = () =>
    run.length >= leastBands &&
    band.length >= leastItems &&
    Math.abs(fromOf(band, across) - Math.min(...run.map((each) => fromOf(each, across)))) <= near
  return (pitched || spaced || centred) && (known || ((pitched || centred) && (like() || listed())))
}

function runsIn(bands: readonly Band[], way: Side, gap: number): Run[] {
  const runs: Band[][] = []
  for (const band of bands) {
    if (joins(runs.at(-1) ?? [], band, way)) runs.at(-1)!.push(band)
    else runs.push([band])
  }
  return runs
    .filter((run) => {
      const full = run.filter((band) => band.length >= leastItems && band.some(({ part }) => classOf(part) === "words"))
      const least = Math.min(...run.slice(1).map((band, at) => fromOf(band, way) - toOf(run[at]!, way)))
      return (
        run.length >= leastBands &&
        full.length > run.length / 2 &&
        least > clearer * gap &&
        (way === "x" || areOneTable(run))
      )
    })
    .map((run) => ({ bands: run, way }))
}

const looks = (a: SplitPart, b: SplitPart) =>
  a.kind !== "words" ||
  b.kind !== "words" ||
  (Math.abs(a.size / b.size - 1) <= sameSize &&
    a.weight === b.weight &&
    a.color.every((each, at) => Math.abs(each - b.color[at]!) < sameColour))

function areOneTable(bands: readonly Band[]): boolean {
  const all = bands.flat()
  if (all.some(({ part }) => classOf(part) !== "words")) return true
  const columns = bandsOf(all, "x", 0)
  if (columns.length < 2 || columns.some((column) => column.length > bands.length)) return true
  const spread = (values: readonly number[]) => Math.max(...values) - Math.min(...values)
  return columns.some((column, at) => {
    const numbers = column.filter((item) => /\d/.test(wordsIn(item))).length
    const toRight = spread(column.map(({ to }) => to.x)) <= near && spread(column.map(({ from }) => from.x)) > 2 * near
    const other = at > 0 && !looks(columns[at - 1]![0]!.part, column[0]!.part)
    return numbers > column.length / 2 || (at > 0 && toRight) || other
  })
}

function twins(a: Band, b: Band): boolean {
  if (a.length < leastItems || b.length < leastItems) return false
  const [[ax, ay], [bx, by]] = [a, b].map((band) => [fromOf(band, "x"), fromOf(band, "y")] as const) as [Spot, Spot]
  const fits = a.filter((item) =>
    b.some(
      (each) =>
        classOf(item.part) === classOf(each.part) &&
        looks(item.part, each.part) &&
        Math.abs(item.from.x - ax - each.from.x + bx) <= Math.max(2 * near, item.to.y - item.from.y) &&
        Math.abs(item.from.y - ay - each.from.y + by) <= 2 * near,
    ),
  )
  return fits.length >= mostShared * Math.max(a.length, b.length)
}

const isVaried = (cells: readonly Band[]) =>
  new Set(cells.map((cell) => cell.map(wordsIn).join(" "))).size >= mostShared * cells.length

function cellsOf(run: Run): Run[] {
  const all = run.bands.flat()
  for (const gap of gapsIn(all, "x")) {
    const columns = bandsOf(all, "x", gap).map((column) => {
      const own = new Set(column)
      return run.bands.map((band) => band.filter((item) => own.has(item)))
    })
    if (columns.length < 2) break
    const areTwins = columns.slice(1).every((column, at) => {
      const each = column.flatMap((cell, row) => {
        const beside = columns[at]![row]!
        return cell.length === 0 || beside.length === 0 ? [] : [twins(beside, cell)]
      })
      return each.length > 0 && each.filter(Boolean).length > mostShared * each.length
    })
    if (areTwins && isVaried(columns.flat().filter((cell) => cell.length > 0)))
      return columns.map((bands) => ({ bands: bands.filter((band) => band.length > 0), way: "y", cells: true }))
  }
  return [run]
}

const heldBy = (runs: readonly Run[]) =>
  runs.flatMap((run) => run.bands.filter((band) => band.length >= leastItems).flat()).length

function bestOf(items: readonly Item[], way: Side) {
  let best: { readonly bands: Item[][]; readonly runs: Run[]; readonly held: number } | undefined
  for (const gap of gapsIn(items, way)) {
    const bands = bandsOf(items, way, gap)
    if (bands.length < leastBands) break
    const runs = runsIn(bands, way, gap)
    const held = heldBy(runs)
    if (held > (best?.held ?? 0)) best = { bands, runs, held }
  }
  return best
}

function besides(items: readonly Item[]): readonly Item[] {
  for (const way of ["y", "x"] as const) {
    const across = way === "y" ? "x" : "y"
    const longs = items.map(({ from, to }) => to[way] - from[way]).toSorted((a, b) => a - b)
    const least = Math.max(wallShare * longOf(items, way), wallTimes * longs[longs.length >> 1]!)
    const wall = items.find(
      (item) =>
        item.to[way] - item.from[way] > least &&
        items.every(
          (each) =>
            each === item || each.from[across] >= item.to[across] - 1 || each.to[across] <= item.from[across] + 1,
        ),
    )
    if (wall !== undefined) return items.filter((each) => each !== wall)
  }
  return items
}

function groupsIn(all: readonly Item[], depth = 0): Run[] {
  if (all.length < leastBands * leastItems || depth > deepest) return []
  const items = besides(all)
  if (items.length < all.length) return groupsIn(items, depth + 1)
  const levels = bandsOf(items, "y", 0)
  for (const way of ["y", "x"] as const) {
    const best = bestOf(items, way)
    if (best === undefined) continue
    if (way === "x" && levels.length > 1) {
      const all = best.runs.flatMap(({ bands }) => bands)
      if (all.filter((band) => bandsOf(band, "y", 0).length > 1).length < tallShare * all.length) continue
    }
    const used = new Set(best.runs.flatMap((run) => run.bands.flat()))
    const between: Item[][] = [[]]
    for (const band of best.bands) {
      if (!used.has(band[0]!)) between.at(-1)!.push(...band)
      else if (between.at(-1)!.length > 0) between.push([])
    }
    return [...best.runs, ...between.flatMap((rest) => groupsIn(rest, depth + 1))]
  }
  for (const way of ["x", "y"] as const) {
    const widest = gapsIn(items, way).at(-1)!
    if (widest < gutter) continue
    const parts = bandsOf(items, way, widest - 0.5)
    if (parts.length > 1) {
      const found = parts.flatMap((part) => groupsIn(part, depth + 1))
      if (found.length > 0) return found
    }
  }
  return levels.length > 1 ? levels.flatMap((level) => groupsIn(level, depth + 1)) : []
}

const wordsIn = ({ part }: Item) => (part.kind === "shape" || part.text === undefined ? "" : part.text)

const tallOf = ({ part }: Item) => (part.kind === "words" ? part.size : part.box.h)

function rowNameFor(band: Band, role: SplitGroup["role"]): string {
  const named = band.filter(
    (item) => /\p{L}{2}/u.test(wordsIn(item)) && !(item.part.kind === "picture" && item.part.unsure === true),
  )
  const read = named.filter(({ part }) => part.kind === "words")
  const heard = read.length > 0 ? read : named
  const most = Math.max(...heard.map(tallOf))
  const said = heard
    .filter((item) => tallOf(item) > most * (1 - sameSize))
    .toSorted((a, b) => a.from.x - b.from.x || a.from.y - b.from.y)[0]
  const plain = said === undefined ? "" : wordsIn(said).replace(/\s+/g, " ").trim()
  const name =
    (plain.length > longName ? "" : plain) ||
    said?.part.name ||
    (band.find(({ part }) => part.kind !== "words")?.part.name ?? "")
  return `${role === "row" ? "Row" : "Group"} ${name}`.trim()
}

export const isLeftOut = (layer: SplitLayer) =>
  layer.kind === "group" && (layer.role === "status" || layer.role === "message")

function isInCorner({ kind, box }: SplitPart, holder: SplitPart | undefined): boolean {
  if (kind !== "picture" || holder?.kind !== "shape") return false
  const [round, over] = [Math.max(holder.radius[0], holder.radius[1]), holder.box]
  const sides = [box.x - over.x, box.x + box.w - over.x - over.w]
  const isSmall = box.w < cornerWide * round && box.h < cornerWide * round
  return isSmall && Math.abs(box.y - over.y) < cornerNear && sides.some((off) => Math.abs(off) < cornerNear)
}

export function withGroups(layers: readonly SplitPart[]): SplitLayer[] {
  const homes = new Map<number, SplitPart[]>()
  for (const layer of layers) homes.set(layer.parent, [...(homes.get(layer.parent) ?? []), layer])
  const names = new Set(layers.map(({ name }) => name))
  const only = (name: string) => {
    let [own, count] = [name, 1]
    while (names.has(own)) own = `${name} ${String((count += 1))}`
    names.add(own)
    return own
  }
  let next = Math.max(...layers.map(({ id }) => id)) + 1
  const [first, moved] = [new Map<number, SplitGroup>(), new Map<number, number>()]
  const page = layers.find(({ parent }) => parent < 0)
  const put = (group: SplitGroup, held: ReadonlySet<number>, parts: readonly SplitPart[]) => {
    first.set(parts.find(({ id }) => held.has(id))!.id, group)
    for (const id of held) moved.set(id, group.id)
  }
  const size = page === undefined ? undefined : { width: page.box.w, height: page.box.h }
  const onPage = page === undefined ? [] : (homes.get(page.id) ?? [])
  const taken = (own: readonly SplitPart[], name: string, role: SplitGroup["role"]) => {
    for (const parent of new Set(own.map((part) => part.parent))) {
      const parts = own.filter((part) => part.parent === parent)
      const all = parts.map(itemOf)
      const [x, y] = [fromOf(all, "x"), fromOf(all, "y")]
      const box = { x, y, w: toOf(all, "x") - x, h: toOf(all, "y") - y }
      put({ id: next, parent, name: only(name), box, kind: "group", role }, new Set(parts.map(({ id }) => id)), parts)
      next += 1
    }
  }
  if (size !== undefined) {
    const inPage = layers.filter(({ parent }) => parent >= 0)
    const bar = statusBar(inPage, size)
    taken(bar, "Status bar", "status")
    const over = messageOver(layers, size)
    if (over?.isSure === true) {
      const inside = insideOf(inPage, over).filter((part) => !bar.includes(part))
      const held = new Set(inside.map(({ id }) => id))
      const isPlain = over.from !== "" && over.from.length <= longName && privateIn(over.from) === undefined
      const parts = inside.filter(({ parent }) => !held.has(parent))
      const says = (part: SplitPart): boolean =>
        classOf(part) === "words" || inside.some((each) => each.parent === part.id && says(each))
      const holders = new Map(layers.map((layer) => [layer.id, layer]))
      const spoken = new Set(parts.filter(says).map(({ parent }) => parent))
      taken(
        parts.filter((part) => spoken.has(part.parent) || isInCorner(part, holders.get(part.parent))),
        isPlain ? `Message from ${over.from}` : "Message on top",
        "message",
      )
    }
    for (const row of cutRows(
      onPage.filter(({ id }) => !moved.has(id)),
      size,
    ))
      taken(row, "Cut row", "group")
  }
  for (const [parent, own] of homes) {
    if (parent < 0) continue
    const parts = own.filter(({ id }) => !moved.has(id))
    const [items, lines] = [false, true].map((line) => parts.map(itemOf).filter((item) => isLine(item) === line)) as [
      Item[],
      Item[],
    ]
    for (const { bands, way, cells } of groupsIn(items).flatMap((run) => (run.way === "y" ? cellsOf(run) : [run]))) {
      const across = way === "y" ? "x" : "y"
      const all = bands.flat()
      const [from, to] = [fromOf(all, across), toOf(all, across)]
      for (const band of bands) {
        if (band.length < leastItems) continue
        const [start, long] = [fromOf(band, way), longOf(band, way)]
        const box =
          way === "y" ? { x: from, y: start, w: to - from, h: long } : { x: start, y: from, w: long, h: to - from }
        const role = way === "y" && cells !== true ? ("row" as const) : ("group" as const)
        const group: SplitGroup = { id: next, parent, name: only(rowNameFor(band, role)), box, kind: "group", role }
        next += 1
        const within = lines.filter(
          ({ from: a, to: b }) => a.x >= box.x && a.y >= box.y && b.x <= box.x + box.w && b.y <= box.y + box.h,
        )
        const held = new Set([...band, ...within].map(({ part }) => part.id))
        put(group, held, parts)
      }
    }
  }
  return layers.flatMap((layer): SplitLayer[] => {
    const group = first.get(layer.id)
    const parent = moved.get(layer.id)
    const own = parent === undefined ? layer : { ...layer, parent }
    return group === undefined ? [own] : [group, own]
  })
}
