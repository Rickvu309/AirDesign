import { type Graph, type Places, type Rect, type Size, holdersOf, hullOf, room } from "./graph-shape.js"

export type Knobs = {
  readonly right: boolean
  readonly turned: readonly string[]
  readonly wide: number
  readonly fold: number
  readonly x: number
  readonly y: number
}

export type Work = { work: number }
export type Laid = Size & { readonly within: Places }
type Link = {
  readonly a: number
  readonly b: number
  readonly from: string
  readonly to: string
  readonly label: Size | undefined
  readonly path: boolean
}
type Cell = { readonly item: number; readonly size: number; readonly at: (id: string) => number }
type Tie = {
  readonly cell: Cell
  readonly id: string
  readonly own: string
  readonly weight: number
  readonly path: boolean
}

const sweeps = 10
const ordered = 6
const sweepWork = 40

const shifted = (rects: Places, x: number, y: number): Places =>
  new Map([...rects].map(([id, rect]) => [id, { ...rect, x: rect.x + x, y: rect.y + y }]))

function linksIn(graph: Graph, ids: readonly string[]): readonly Link[] {
  const holder = new Map(ids.flatMap((id, at) => [id, ...insideOf(graph, id)].map((held) => [held, at] as const)))
  return graph.lines.flatMap(({ from, to, label, path }) => {
    const a = holder.get(from)
    const b = holder.get(to)
    return a === undefined || b === undefined || a === b ? [] : [{ a, b, from, to, label, path }]
  })
}

const insideOf = (graph: Graph, id: string): readonly string[] =>
  (graph.groups.find((group) => group.id === id)?.holds ?? []).flatMap((held) => [held, ...insideOf(graph, held)])

function forwardLinks(count: number, links: readonly Link[]): readonly Link[] {
  const state = new Map<number, "open" | "done">()
  const forward: Link[] = []
  const visit = (at: number) => {
    state.set(at, "open")
    const out = links.filter(({ a }) => a === at)
    for (const link of [...out.filter(({ path }) => path), ...out.filter(({ path }) => !path)]) {
      if (state.get(link.b) === "open") continue
      forward.push(link)
      if (state.get(link.b) === undefined) visit(link.b)
    }
    state.set(at, "done")
  }
  const heads = Array.from({ length: count }, (_, at) => at)
  const start = links.find(({ path, a }) => path && !links.some((other) => other.path && other.b === a))?.a
  const sources = heads.filter((at) => !links.some(({ b }) => b === at))
  for (const at of [...(start === undefined ? [] : [start]), ...sources, ...heads])
    if (state.get(at) === undefined) visit(at)
  return forward
}

function ranksOf(sizes: readonly number[], links: readonly Link[], wide: number): readonly number[] {
  const count = sizes.length
  if (links.length === 0) {
    const each = Math.ceil(count / wide)
    return sizes.map((_, at) => Math.floor(at / each))
  }
  const forward = forwardLinks(count, links)
  const ranks = sizes.map(() => 0)
  for (let round = 0; round < count; round += 1)
    for (const { a, b } of forward) ranks[b] = Math.max(ranks[b]!, ranks[a]! + 1)
  for (const at of ranks.keys()) {
    const out = forward.filter(({ a }) => a === at)
    if (out.length > 0 && !forward.some(({ b }) => b === at)) ranks[at] = Math.min(...out.map(({ b }) => ranks[b]!)) - 1
  }
  const load = Array.from({ length: Math.max(...ranks) + 1 }, () => 0)
  const loose = (at: number) => !links.some(({ a, b }) => a === at || b === at)
  sizes.forEach((size, at) => (loose(at) ? undefined : (load[ranks[at]!] = load[ranks[at]!]! + size)))
  sizes.forEach((size, at) => {
    if (!loose(at)) return
    const rank = load.indexOf(Math.min(...load))
    ranks[at] = rank
    load[rank] = load[rank]! + size
  })
  return ranks
}

function settled(
  cells: readonly Cell[],
  wanted: ReadonlyMap<Cell, { at: number; weight: number }>,
  gap: (one: Cell, two: Cell) => number,
) {
  type Pool = { at: number; weight: number; count: number }
  const offsets: number[] = []
  const pools: Pool[] = []
  let offset = 0
  cells.forEach((cell, index) => {
    const before = cells[index - 1]
    if (before !== undefined) offset += (before.size + cell.size) / 2 + gap(before, cell)
    offsets.push(offset)
    const { at, weight } = wanted.get(cell)!
    pools.push({ at: at - offset, weight, count: 1 })
    while (pools.length > 1 && pools.at(-2)!.at > pools.at(-1)!.at) {
      const [low, high] = pools.splice(-2) as [Pool, Pool]
      const sum = low.weight + high.weight
      pools.push({
        at: (low.at * low.weight + high.at * high.weight) / sum,
        weight: sum,
        count: low.count + high.count,
      })
    }
  })
  return pools
    .flatMap(({ at, count }) => Array.from({ length: count }, () => at))
    .map((at, index) => at + offsets[index]!)
}

type Extent = { readonly main: number; readonly cross: number }

function inRanks(
  graph: Graph,
  ids: readonly string[],
  items: readonly Laid[],
  right: boolean,
  knobs: Knobs,
  prior: Places | undefined,
  tally: Work,
): Laid {
  const turn = (size: Size): Extent => (right ? { main: size.w, cross: size.h } : { main: size.h, cross: size.w })
  const middle = (rect: Rect) => (right ? rect.y + rect.h / 2 : rect.x + rect.w / 2)
  const sizes = items.map(turn)
  const links = linksIn(graph, ids)
  const ranks = ranksOf(
    sizes.map(({ cross }) => cross),
    links,
    knobs.wide,
  )
  const last = Math.max(...ranks)
  const columns: Cell[][] = Array.from({ length: last + 1 }, () => [])
  const cells = items.map((laid, item): Cell => ({
    item,
    size: sizes[item]!.cross,
    at: (id) => middle(laid.within.get(id)!) - sizes[item]!.cross / 2,
  }))
  cells.forEach((cell, item) => columns[ranks[item]!]!.push(cell))
  const ties = new Map<Cell, { before: Tie[]; after: Tie[] }>(cells.map((cell) => [cell, { before: [], after: [] }]))
  for (const link of links) {
    const back = ranks[link.a]! > ranks[link.b]!
    const [low, high] = back ? [link.b, link.a] : [link.a, link.b]
    const [lowId, highId] = back ? [link.to, link.from] : [link.from, link.to]
    if (ranks[low] === ranks[high]) continue
    const chain: { cell: Cell; id: string }[] = [{ cell: cells[low]!, id: lowId }]
    for (let rank = ranks[low]! + 1; rank < ranks[high]!; rank += 1) {
      const cell: Cell = {
        item: -1,
        size: link.label === undefined ? 0 : turn(link.label).cross + 2 * room.label,
        at: () => 0,
      }
      columns[rank]!.push(cell)
      ties.set(cell, { before: [], after: [] })
      chain.push({ cell, id: "" })
    }
    chain.push({ cell: cells[high]!, id: highId })
    chain.slice(1).forEach((next, at) => {
      const held = chain[at]!
      const weight = 1 + 3 * (Number(next.cell.item < 0) + Number(held.cell.item < 0))
      ties.get(held.cell)!.after.push({ cell: next.cell, id: next.id, own: held.id, weight, path: link.path })
      ties.get(next.cell)!.before.push({ cell: held.cell, id: held.id, own: next.id, weight, path: link.path })
    })
  }
  const outer = new Map<Cell, number>()
  if (prior !== undefined)
    cells.forEach((cell, item) => {
      const held = new Set([ids[item]!, ...insideOf(graph, ids[item]!)])
      const pulls = graph.lines.flatMap(({ from, to }) =>
        held.has(from) !== held.has(to) ? [middle(prior.get(held.has(from) ? to : from)!)] : [],
      )
      if (pulls.length > 0) outer.set(cell, pulls.reduce((sum, each) => sum + each, 0) / pulls.length)
    })
  const spots = new Map<Cell, number>()
  const gap = (one: Cell, two: Cell) =>
    one.item < 0 || two.item < 0 ? room.lanes : room.boxes * (right ? knobs.y : knobs.x)
  for (const column of columns) {
    let at = 0
    for (const cell of column) {
      spots.set(cell, at + cell.size / 2)
      at += cell.size + room.boxes
    }
  }
  tally.work += sweeps * sweepWork * (ties.size + links.length)
  for (let sweep = 0; sweep < sweeps; sweep += 1) {
    const forward = sweep % 2 === 0
    for (const column of forward ? columns : columns.toReversed()) {
      const wanted = new Map(
        column.map((cell) => {
          const { before, after } = ties.get(cell)!
          const [near, far] = forward ? [before, after] : [after, before]
          const pinned = near.filter(({ path }) => path)
          const path = pinned.length > 0 || far.some((tie) => tie.path)
          const pulls = pinned.length > 0 ? pinned : path ? [] : sweep < ordered ? near : [...near, ...far]
          const weight = pulls.reduce((sum, tie) => sum + tie.weight, 0)
          const at =
            weight === 0
              ? spots.get(cell)!
              : pulls.reduce(
                  (sum, tie) => sum + tie.weight * (spots.get(tie.cell)! + tie.cell.at(tie.id) - cell.at(tie.own)),
                  0,
                ) / weight
          return [cell, { at, weight: path ? 1e6 : Math.max(weight, 0.1) }] as const
        }),
      )
      if (sweep < ordered) {
        const key = (cell: Cell) =>
          ties.get(cell)!.before.length + ties.get(cell)!.after.length === 0 ? outer.get(cell) : undefined
        if (column.every((cell) => key(cell) !== undefined)) column.sort((one, two) => key(one)! - key(two)!)
        else column.sort((one, two) => wanted.get(one)!.at - wanted.get(two)!.at)
      }
      settled(column, wanted, gap).forEach((at, index) => spots.set(column[index]!, at))
    }
  }
  const top = Math.min(...cells.map((cell) => spots.get(cell)! - cell.size / 2))
  const mains = columns.map((column) => Math.max(0, ...column.map(({ item }) => (item < 0 ? 0 : sizes[item]!.main))))
  const starts: number[] = []
  let running = 0
  mains.forEach((size, rank) => {
    starts.push(running)
    const over = links.filter(
      ({ a, b }) => Math.min(ranks[a]!, ranks[b]!) <= rank && Math.max(ranks[a]!, ranks[b]!) > rank,
    )
    const close = over.filter(({ a, b }) => Math.abs(ranks[a]! - ranks[b]!) === 1)
    const bent = close.filter(({ a, b, from, to }) => {
      const [one, two] = [items[a]!.within.get(from)!, items[b]!.within.get(to)!]
      const lean = spots.get(cells[a]!)! + cells[a]!.at(from) - spots.get(cells[b]!)! - cells[b]!.at(to)
      return Math.abs(lean) >= (turn(one).cross + turn(two).cross) / 2 - 2 * room.line
    }).length
    const words = Math.max(0, ...close.map(({ label }) => (label === undefined ? 0 : turn(label).main)))
    const lanes = bent === 0 ? 0 : (bent + 1) * room.lanes
    const least =
      links.length === 0
        ? room.boxes
        : words === 0
          ? Math.max(room.ranks, room.turn + lanes)
          : words + 2 * room.turn + lanes
    running += size + least * (right ? knobs.x : knobs.y)
  })
  const within = new Map<string, Rect>()
  items.forEach((laid, item) => {
    const main = starts[ranks[item]!]! + (mains[ranks[item]!]! - sizes[item]!.main) / 2
    const cross = spots.get(cells[item]!)! - sizes[item]!.cross / 2 - top
    for (const [id, rect] of shifted(laid.within, right ? main : cross, right ? cross : main)) within.set(id, rect)
  })
  const [main, cross] = [
    starts[last]! + mains[last]!,
    Math.max(...cells.map((cell) => spots.get(cell)! + cell.size / 2)) - top,
  ]
  return { w: right ? main : cross, h: right ? cross : main, within }
}

const mirrored = (laid: Laid, right: boolean): Laid => ({
  ...laid,
  within: new Map(
    [...laid.within].map(([id, rect]) => [
      id,
      right ? { ...rect, x: laid.w - rect.x - rect.w } : { ...rect, y: laid.h - rect.y - rect.h },
    ]),
  ),
})

function laidOut(graph: Graph, id: string, right: boolean, knobs: Knobs, prior: Places | undefined, tally: Work): Laid {
  const box = graph.boxes.find((each) => each.id === id)
  if (box !== undefined) return { w: box.w, h: box.h, within: new Map([[id, { x: 0, y: 0, w: box.w, h: box.h }]]) }
  const group = graph.groups.find((each) => each.id === id)!
  const inner = levelOf(graph, group.holds, right, { ...knobs, fold: 1 }, prior, tally)
  const hull = hullOf([{ x: 0, y: 0, w: inner.w, h: inner.h }], group.title)
  return {
    w: hull.w,
    h: hull.h,
    within: new Map([...shifted(inner.within, room.group, -hull.y), [id, { ...hull, x: 0, y: 0 }]]),
  }
}

function levelOf(
  graph: Graph,
  ids: readonly string[],
  right: boolean,
  knobs: Knobs,
  prior: Places | undefined,
  tally: Work,
): Laid {
  const items = ids.map((id) => laidOut(graph, id, knobs.turned.includes(id) ? !right : right, knobs, prior, tally))
  if (knobs.fold === 1) return inRanks(graph, ids, items, right, knobs, prior, tally)
  const ranks = ranksOf(
    items.map(({ w, h }) => (right ? h : w)),
    linksIn(graph, ids),
    1,
  )
  const each = Math.ceil((Math.max(...ranks) + 1) / knobs.fold)
  const bands = Array.from({ length: knobs.fold }, (_, band) =>
    ids.filter((_, at) => Math.floor(ranks[at]! / each) === band),
  ).filter((band) => band.length > 0)
  const folded: Graph = {
    ...graph,
    groups: [...graph.groups, ...bands.map((holds, at) => ({ id: bandId(at), holds }))],
  }
  const rows = bands.map((band, at) => {
    const row = inRanks(
      graph,
      band,
      band.map((id) => items[ids.indexOf(id)]!),
      right,
      knobs,
      prior,
      tally,
    )
    const turned = at % 2 === 0 ? row : mirrored(row, right)
    return { ...turned, within: new Map([...turned.within, [bandId(at), { x: 0, y: 0, w: row.w, h: row.h }]]) }
  })
  return inRanks(
    folded,
    bands.map((_, at) => bandId(at)),
    rows,
    !right,
    knobs,
    undefined,
    tally,
  )
}

const bandId = (at: number) => ` band ${String(at)}`

export function placed(graph: Graph, knobs: Knobs, tally: Work): Laid {
  const held = new Set(graph.groups.flatMap(({ holds }) => holds))
  const top = [...graph.boxes, ...graph.groups].map(({ id }) => id).filter((id) => !held.has(id))
  const once = levelOf(graph, top, knobs.right, knobs, undefined, tally)
  return graph.groups.length === 0 ? once : levelOf(graph, top, knobs.right, knobs, once.within, tally)
}

const most = 2.6

export const fits = ({ w, h }: Size, { box }: Graph) => w + 1 <= box.w && h + 1 <= box.h

export function centred(graph: Graph, laid: Laid): Places {
  const x = graph.box.x + (graph.box.w - laid.w) / 2
  const y = graph.box.y + (graph.box.h - laid.h) / 2
  const settledIn = new Map<string, Rect>()
  for (const { id } of graph.boxes) {
    const rect = laid.within.get(id)!
    settledIn.set(id, { ...rect, x: Math.round(rect.x + x), y: Math.round(rect.y + y) })
  }
  return withGroups(graph, settledIn)
}

export function stretched(graph: Graph, knobs: Knobs, least: Laid, tally: Work): Laid {
  let kept = { knobs, laid: least }
  for (const [axis, side] of [
    ["x", "w"],
    ["y", "h"],
  ] as const) {
    const from = kept.laid[side]
    const at = (stretch: number) => {
      const tried = { ...knobs, ...kept.knobs, [axis]: stretch }
      const laid = placed(graph, tried, tally)
      if (fits(laid, graph)) kept = { knobs: tried, laid }
      return laid
    }
    const full = at(most)
    if (kept.laid === full || full[side] <= from) continue
    const share = Math.min(1, (graph.box[side] - 1 - from) / (full[side] - from))
    for (const part of [0.97, 0.6]) if (kept.laid === at(1 + (most - 1) * share * part)) break
  }
  return kept.laid
}

export function withGroups(graph: Graph, boxes: Places): Places {
  const places = new Map(boxes)
  const deepest = graph.groups.toSorted((one, two) => holdersOf(graph, two.id).length - holdersOf(graph, one.id).length)
  for (const { id, holds, title } of deepest)
    places.set(
      id,
      hullOf(
        holds.map((held) => places.get(held)!),
        title,
      ),
    )
  return places
}
