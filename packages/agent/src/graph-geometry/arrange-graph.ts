import {
  type Graph,
  type GraphBox,
  type GraphLine,
  type Places,
  type Rect,
  type Size,
  flipped,
  holdersOf,
  inside,
  overlaps,
  room,
  titleIn,
} from "./graph-shape.js"
import { type Knobs, type Laid, centred, fits, placed, stretched, withGroups } from "./place-boxes.js"
import type { Fault } from "./read-graph.js"
import { type Route, type Scene, sceneOf } from "./line-scene.js"
import { type Drawn, type Tally, routeLine } from "./route-line.js"
import { costOf, routeAll, settle } from "./route-lines.js"

export type Arranged = {
  readonly boxes: Readonly<Record<string, Rect>>
  readonly groups: Readonly<Record<string, Rect>>
  readonly titles: Readonly<Record<string, Rect>>
  readonly lines: readonly Readonly<Record<string, unknown>>[]
}

type Tried = { readonly places: Places; readonly drawn: Drawn; readonly extra: number; readonly cost: number }

const workMost = 800_000
const widest = 4
const turnsMost = 3
const nearly = 1.15
const most = { routed: 6, settled: 2 }
const shares = { place: 0.3, route: 0.6 }
const guess = { through: 150, cross: 150, fill: 0 }
const turnedCost = 60
const foldCost = 120
const px = (size: number) => `${String(Math.ceil(size))} px`
const across = ({ w, h }: Size) => `${String(Math.ceil(w))} × ${px(h)}`
const named = ({ from, to }: GraphLine) => `${from} to ${to}`

function turnsOf(ids: readonly string[]): readonly (readonly string[])[] {
  if (ids.length > turnsMost) return [[], ids, ...ids.map((id) => [id])]
  return ids.reduce<readonly (readonly string[])[]>((all, id) => [...all, ...all.map((each) => [...each, id])], [[]])
}

function knobsFor(graph: Graph): readonly Knobs[] {
  const joined = (holds: readonly string[]) => {
    const holder = (id: string) => holds.find((held) => held === id || holdersOf(graph, id).includes(held))
    return graph.lines.some(({ from, to }) => {
      const [one, two] = [holder(from), holder(to)]
      return one !== undefined && two !== undefined && one !== two
    })
  }
  const crowds = graph.groups.filter(({ holds }) => holds.length > 1)
  const loose = Math.max(
    0,
    ...crowds.filter(({ holds }) => !joined(holds)).map(({ holds }) => holds.length),
    graph.lines.length === 0 ? graph.boxes.length : 0,
  )
  const wides = loose > 2 ? Array.from({ length: Math.min(widest, loose) }, (_, at) => at + 1) : [1]
  const rights = graph.direction === undefined ? [true, false] : [graph.direction === "right"]
  const folds = graph.direction === undefined && graph.boxes.length > 3 ? [1, 2, 3] : [1]
  return folds.flatMap((fold) =>
    wides.flatMap((wide) =>
      turnsOf(crowds.map(({ id }) => id)).flatMap((turned) =>
        rights.map((right) => ({ right, turned, wide, fold, x: 1, y: 1 })),
      ),
    ),
  )
}

function whyNot(graph: Graph, scene: Scene, drawn: Drawn): Fault {
  const at = drawn.findIndex((route) => route === undefined)
  const line = graph.lines[at]!
  const tally = { work: 0, most: Infinity }
  const tries = (loose: Parameters<typeof routeLine>[5], as: GraphLine = line) =>
    routeLine(scene, graph.lines.with(at, as), drawn, at, tally, loose) !== undefined
  const field = `lines[${String(at)}]`
  const start = `The line ${named(line)} cannot be drawn cleanly: `
  if (line.path && tries({}, { ...line, path: false }))
    return {
      field,
      note: `${start}it is on the path, and nothing keeps it straight. Line up ${line.from} and ${line.to}, or take one off the path.`,
    }
  if (line.label !== undefined && tries({ labels: true }))
    return {
      field,
      note: `${start}its ${across(line.label)} label has no clear place. Shorten the label, break it over two lines, or leave ${px(line.label.w + 2 * room.turn)} between ${line.from} and ${line.to}.`,
    }
  if (tries({ lines: true }))
    return {
      field,
      note: `${start}other lines fill the way. Leave more room around ${line.from} and ${line.to}, or drop a line.`,
    }
  const [from, to] = [scene.places.get(line.from)!, scene.places.get(line.to)!]
  const span = {
    x: Math.min(from.x, to.x),
    y: Math.min(from.y, to.y),
    w: Math.max(from.x + from.w, to.x + to.w) - Math.min(from.x, to.x),
    h: Math.max(from.y + from.h, to.y + to.h) - Math.min(from.y, to.y),
  }
  const between = graph.boxes.filter(
    ({ id }) => id !== line.from && id !== line.to && overlaps(scene.places.get(id)!, span),
  )
  return {
    field,
    note:
      between.length === 0
        ? `${start}${line.from} and ${line.to} are too close. Leave ${px(2 * room.turn)} between them.`
        : `${start}${between.map(({ id }) => id).join(", ")} ${between.length === 1 ? "stands" : "stand"} between ${line.from} and ${line.to}. Move ${between.length === 1 ? "it" : "them"}, or leave ${px(2 * room.turn)} free around.`,
  }
}

type Holders = ReadonlyMap<string, readonly string[]>
const holdersIn = (graph: Graph): Holders =>
  new Map([...graph.boxes, ...graph.groups].map(({ id }) => [id, holdersOf(graph, id)]))

function clash(graph: Graph, places: Places, holders: Holders): Fault | undefined {
  const title = new Map(
    graph.groups.flatMap((group) =>
      group.title === undefined ? [] : [[group.id, titleIn(places.get(group.id)!, group.title)] as const],
    ),
  )
  const all = [...graph.boxes, ...graph.groups].filter(({ id }) => places.has(id))
  for (const [at, { id }] of all.entries()) {
    if (!inside(places.get(id)!, graph.box))
      return { field: "boxes", note: `${id} leaves the box. Move it inside, or widen box.` }
    for (const other of all.slice(at + 1)) {
      if (holders.get(id)!.includes(other.id) || holders.get(other.id)!.includes(id)) continue
      if (overlaps(places.get(id)!, places.get(other.id)!))
        return { field: "boxes", note: `${id} and ${other.id} overlap. Move one of them.` }
    }
    const over = [...title].find(
      ([group, rect]) => group !== id && overlaps(rect, places.get(id)!) && !holders.get(group)!.includes(id),
    )
    if (over !== undefined) return { field: "groups", note: `${id} covers the title of ${over[0]}. Move it down.` }
  }
  return undefined
}

const fewest = 20
const stepsAcross = 40

function besideFixed(graph: Graph, holders: Holders): Places | Fault {
  const places = new Map<string, Rect>()
  for (const { id, w, h, at } of graph.boxes) if (at !== undefined) places.set(id, { ...at, w, h })
  const partly = (): Graph => {
    const kept = (id: string): boolean =>
      places.has(id) || (graph.groups.find((group) => group.id === id)?.holds.some(kept) ?? false)
    return {
      ...graph,
      boxes: graph.boxes.filter(({ id }) => places.has(id)),
      groups: graph.groups.filter(({ id }) => kept(id)).map((group) => ({ ...group, holds: group.holds.filter(kept) })),
    }
  }
  const joined = ({ id }: GraphBox) =>
    graph.lines
      .flatMap(({ from, to, label }) =>
        from === id || to === id ? [{ id: from === id ? to : from, after: to === id, label }] : [],
      )
      .filter((link) => places.has(link.id))
  const free = graph.boxes.filter(({ at }) => at === undefined)
  while (free.length > 0) {
    free.sort((one, two) => joined(two).length - joined(one).length)
    const box = free.shift()!
    const links = joined(box)
    const open: { readonly rect: Rect; readonly cost: number }[] = []
    const spots = (from: number, size: number, own: number, lines: readonly number[]) => {
      const step = Math.max(fewest, Math.ceil(size / stepsAcross))
      return [
        ...lines.filter((at) => at >= from && at + own <= from + size),
        ...Array.from({ length: Math.max(0, Math.floor((size - own) / step) + 1) }, (_, at) => from + at * step),
      ]
    }
    const middles = links.map((link) => places.get(link.id)!)
    for (const x of spots(
      graph.box.x,
      graph.box.w,
      box.w,
      middles.map((rect) => Math.round(rect.x + (rect.w - box.w) / 2)),
    ))
      for (const y of spots(
        graph.box.y,
        graph.box.h,
        box.h,
        middles.map((rect) => Math.round(rect.y + (rect.h - box.h) / 2)),
      )) {
        const rect = { x, y, w: box.w, h: box.h }
        const cost = links.reduce((sum, link) => {
          const near = places.get(link.id)!
          const [dx, dy] = [x + box.w / 2 - near.x - near.w / 2, y + box.h / 2 - near.y - near.h / 2]
          const [gapX, gapY] = [Math.abs(dx) - (box.w + near.w) / 2, Math.abs(dy) - (box.h + near.h) / 2]
          const lack = Math.max(0, 2 * room.turn + (link.label?.w ?? 0) - gapX)
          const lackDown = Math.max(0, 2 * room.turn + (link.label?.h ?? 0) - gapY)
          const back = link.after ? Math.max(0, -dx) : Math.max(0, dx)
          return (
            sum +
            Math.abs(dx) +
            Math.abs(dy) +
            2 * Math.min(Math.abs(dx), Math.abs(dy)) +
            4 * Math.min(lack, lackDown) +
            back
          )
        }, 0)
        if (![...places.values()].some((held) => overlaps(held, rect, room.boxes))) open.push({ rect, cost })
      }
    const best = open
      .toSorted((one, two) => one.cost - two.cost)
      .find(({ rect }) => {
        places.set(box.id, rect)
        const now = partly()
        const clear = clash(now, withGroups(now, places), holders) === undefined
        places.delete(box.id)
        return clear
      })
    if (best === undefined)
      return {
        field: "boxes",
        note: `No free place of ${across(box)} is left for ${box.id} beside the boxes you fixed. Move one, or make ${box.id} smaller.`,
      }
    places.set(box.id, best.rect)
  }
  return withGroups(graph, places)
}

const route = (graph: Graph, places: Places, extra: number, tally: Tally): Tried => {
  const drawn = routeAll(sceneOf(graph, places), graph.lines, tally)
  return { places, drawn, extra, cost: costOf(drawn) + extra }
}

const polished = (graph: Graph, tried: Tried, tally: Tally): Tried => {
  const drawn = settle(sceneOf(graph, tried.places), graph.lines, tried.drawn, tally)
  return { ...tried, drawn, cost: costOf(drawn) + tried.extra }
}

function tooBig(graph: Graph, { w, h, within }: Laid): Fault {
  const wide = w / graph.box.w > h / graph.box.h
  const see = (id: string) => (wide ? within.get(id)! : flipped(within.get(id)!))
  const rows = graph.boxes.map(({ id }) => {
    const { y, h: tall } = see(id)
    return graph.boxes
      .map((each) => each.id)
      .filter((other) => see(other).y < y + tall / 2 && y + tall / 2 < see(other).y + see(other).h)
  })
  const sizeOf = (row: readonly string[]) => row.reduce((sum, id) => sum + see(id).w, 0)
  const longest = rows
    .reduce((best, row) => (sizeOf(row) > sizeOf(best) ? row : best))
    .toSorted((one, two) => see(one).x - see(two).x)
  const over = px(wide ? w + 1 - graph.box.w : h + 1 - graph.box.h)
  return {
    field: "box",
    note: `The boxes and labels need about ${across({ w: w + 1, h: h + 1 })}, and box is ${across(graph.box)}. Take ${over} off the ${wide ? "width" : "height"} of ${longest.join(", ")} and the labels between them, or draw fewer boxes.`,
  }
}

function guessed(graph: Graph, { within, w, h }: Laid): number {
  const ends = graph.lines.map(({ from, to }) => {
    const [a, b] = [within.get(from)!, within.get(to)!]
    return [a.x + a.w / 2, a.y + a.h / 2, b.x + b.w / 2, b.y + b.h / 2] as const
  })
  const side = (ax: number, ay: number, bx: number, by: number, x: number, y: number) =>
    Math.sign((bx - ax) * (y - ay) - (by - ay) * (x - ax))
  let cost = 0
  for (const [at, [ax, ay, bx, by]] of ends.entries()) {
    const { from, to } = graph.lines[at]!
    cost += Math.abs(ax - bx) + Math.abs(ay - by)
    for (const { id } of graph.boxes) {
      if (id === from || id === to) continue
      const { x, y, w: wide, h: tall } = within.get(id)!
      const falls = side(ax, ay, bx, by, x, y) === side(ax, ay, bx, by, x + wide, y + tall)
      const rises = side(ax, ay, bx, by, x, y + tall) === side(ax, ay, bx, by, x + wide, y)
      const apart =
        Math.max(ax, bx) < x || Math.min(ax, bx) > x + wide || Math.max(ay, by) < y || Math.min(ay, by) > y + tall
      if (!apart && !(falls && rises)) cost += guess.through
    }
    for (const [cx, cy, dx, dy] of ends.slice(at + 1))
      if (
        side(ax, ay, bx, by, cx, cy) * side(ax, ay, bx, by, dx, dy) < 0 &&
        side(cx, cy, dx, dy, ax, ay) * side(cx, cy, dx, dy, bx, by) < 0
      )
        cost += guess.cross
  }
  return cost + guess.fill * Math.max(w / graph.box.w, h / graph.box.h)
}

function freely(graph: Graph): Tried | Fault {
  const tally = { work: 0, most: workMost }
  const holders = holdersIn(graph)
  const past = (share: number) => tally.work > workMost * share
  const over = ({ w, h }: Size) => Math.max(w / graph.box.w, h / graph.box.h)
  const all: { readonly knobs: Knobs; readonly laid: Laid; readonly extra: number; readonly guess: number }[] = []
  for (const knobs of knobsFor(graph)) {
    if (past(shares.place)) break
    const laid = placed(graph, knobs, tally)
    const extra = (knobs.right ? 0 : turnedCost) + (knobs.fold - 1) * foldCost
    all.push({ knobs, laid, extra, guess: guessed(graph, laid) + extra })
  }
  const least = all.map(({ laid }) => laid).reduce((best, laid) => (over(laid) < over(best) ? laid : best))
  const tried: Tried[] = []
  for (const { knobs, laid, extra } of all
    .filter((each) => fits(each.laid, graph))
    .toSorted((one, two) => one.guess - two.guess)) {
    if (tried.length === most.routed || (tried.length > 0 && past(shares.route))) break
    const places = centred(graph, stretched(graph, knobs, laid, tally))
    if (clash(graph, places, holders) === undefined) tried.push(route(graph, places, extra, tally))
  }
  let best: Tried | undefined
  for (const each of tried.toSorted((one, two) => one.cost - two.cost).slice(0, most.settled)) {
    const next = polished(graph, each, tally)
    if (best === undefined || next.cost < best.cost) best = next
  }
  return best === undefined || (best.drawn.includes(undefined) && over(least) > 1 && over(least) <= nearly)
    ? tooBig(graph, least)
    : best
}

const asLine = (line: GraphLine, { sides, along, lane, labelAt }: Route) => ({
  from: { layer: line.from, side: sides[0], along: along[0] },
  to: { layer: line.to, side: sides[1], along: along[1] },
  route: "elbow",
  ...(lane === undefined ? {} : { lane }),
  ...(labelAt === undefined ? {} : { labelAt }),
})

export function arrangeGraph(graph: Graph): Arranged | Fault {
  const fixed = graph.boxes.some(({ at }) => at !== undefined)
  let tried: Tried
  if (fixed) {
    const tally = { work: 0, most: workMost }
    const holders = holdersIn(graph)
    const places = besideFixed(graph, holders)
    if ("note" in places) return places
    const fault = clash(graph, places, holders)
    if (fault !== undefined) return fault
    tried = polished(graph, route(graph, places, 0, tally), tally)
  } else {
    const found = freely(graph)
    if ("note" in found) return found
    tried = found
  }
  const { places, drawn } = tried
  if (drawn.includes(undefined)) return whyNot(graph, sceneOf(graph, places), drawn)
  const rects = (items: readonly { readonly id: string }[]) =>
    Object.fromEntries(items.map(({ id }) => [id, places.get(id)!]))
  return {
    boxes: rects(graph.boxes),
    groups: rects(graph.groups),
    titles: Object.fromEntries(
      graph.groups.flatMap(({ id, title }) => (title === undefined ? [] : [[id, titleIn(places.get(id)!, title)]])),
    ),
    lines: graph.lines.map((line, at) => asLine(line, drawn[at]!)),
  }
}
