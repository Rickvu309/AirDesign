import type { Author, Doom, Node, Write } from "../model/index.js"
import { boxOf, descendantsOf, onDeck, parentOf, propOf, slideOf, upFrom } from "../model/index.js"
import type { End } from "../model/index.js"
import type { NodeId } from "../model/index.js"
import { endsReached, lineRoute } from "../layout/index.js"
import { linesBack, lostEnds, type LostEnds, mayHoldLineEnds } from "./lost-ends.js"
import { type Matrix, apply, boxMatrix, identity, invert } from "../model/index.js"
import type { Measure } from "../layout/index.js"
import type { Box, Point } from "../model/index.js"
import { solveLayout } from "../layout/index.js"
import { applyBeforeFreeing } from "./apply-edit.js"
import { rev } from "../model/index.js"
import { isRefusal } from "../model/index.js"
import { onTop } from "./view-of.js"

const sweeper: Author = { kind: "person", id: "line-ends" }

function placeOf(doom: Doom, boxes: () => ReadonlyMap<NodeId, Box>, id: NodeId): Matrix {
  if (doom.nodes.get(id)?.type === "slide") return identity
  const chain: Node[] = []
  for (const at of upFrom(doom.nodes, id)) {
    if (at.type === "slide") break
    chain.unshift(at)
  }
  const laid = boxes()
  return chain.reduce((matrix, node) => boxMatrix(matrix, boxOf(node, laid)), identity)
}

const settle = (value: number) => Math.round(value * 1e6) / 1e6

export const mayLeaveDeck = (before: Doom, writes: readonly Write[]): boolean =>
  writes.some((write) => {
    if (write.prop !== "parent" || !before.nodes.has(write.node)) return false
    const parent = write.value as { readonly id: NodeId } | null
    return parent === null || !onDeck(before.nodes, parent.id)
  })

const namesOffDeck = (before: Doom, value: unknown): boolean =>
  typeof value === "object" &&
  value !== null &&
  [(value as { start?: unknown }).start, (value as { end?: unknown }).end].some(
    (end) => typeof end === "object" && end !== null && "node" in end && !onDeck(before.nodes, end.node as NodeId),
  )

const mayDrawOffDeck = (before: Doom, writes: readonly Write[]): boolean =>
  writes.some((write) => write.prop === "geometry" && namesOffDeck(before, write.value))

const mayBringBack = (before: Doom, writes: readonly Write[]): boolean =>
  writes.some(
    (write) =>
      write.prop === "parent" &&
      write.value !== null &&
      before.nodes.has(write.node) &&
      !onDeck(before.nodes, write.node),
  )

function paintedBack(last: Doom, after: Doom, lines: readonly NodeId[]): readonly LostEnds[] {
  const back: LostEnds[] = []
  for (const line of lines) {
    const now = propOf(after.nodes.get(line), "geometry")
    if (now?.kind !== "line" || !onDeck(last.nodes, line)) continue
    const dead = (end: End) => ("node" in end && !onDeck(after.nodes, end.node) ? end.node : null)
    const [start, end] = [dead(now.start), dead(now.end)]
    if (start === null && end === null) continue
    if ([start, end].every((shape) => shape === null || onDeck(last.nodes, shape))) back.push({ line, start, end })
  }
  return back
}

function paintedEnds(into: Doom, writes: readonly Write[], measure: Measure): readonly Write[] {
  const drawn = new Set(
    writes.flatMap((write) => (write.prop === "parent" || write.prop === "geometry" ? [write.node] : [])),
  )
  const freed: Write[] = []
  for (const line of drawn) {
    const now = propOf(into.nodes.get(line), "geometry")
    const parent = parentOf(into.nodes.get(line))
    const slide = slideOf(into, line)
    if (now?.kind !== "line" || parent == null || slide === undefined || !onDeck(into.nodes, line)) continue
    const dead = (end: End) => "node" in end && !onDeck(into.nodes, end.node)
    if (!dead(now.start) && !dead(now.end)) continue
    const route = lineRoute(
      into,
      solveLayout(into, slide, measure, undefined, endsReached(into, slide, [line, ...nodeEnds(now)])),
      parent.id,
      now,
      line,
    )
    const base = writes.find((write) => write.node === line && write.prop === "geometry")?.base
    freed.push({
      node: line,
      prop: "geometry",
      value: { ...now, start: dead(now.start) ? route.from : now.start, end: dead(now.end) ? route.to : now.end },
      ...(base === undefined ? {} : { base }),
    })
  }
  return freed
}

const nodeEnds = (line: { readonly start: End; readonly end: End }): readonly NodeId[] =>
  [line.start, line.end].flatMap((end) => ("node" in end ? [end.node] : []))

export function freedTops(doom: Doom, slide: NodeId, ids: readonly NodeId[]): ReadonlySet<NodeId> {
  const leaving = new Set<NodeId>(ids)
  for (const id of ids) for (const node of descendantsOf(doom, id)) leaving.add(node.id)
  const reaching: NodeId[] = []
  for (const node of descendantsOf(doom, slide)) {
    const line = propOf(node, "geometry")
    if (line?.kind !== "line" || leaving.has(node.id)) continue
    const ends = nodeEnds(line)
    if (ends.some((end) => leaving.has(end))) reaching.push(node.id, ...ends)
  }
  return endsReached(doom, slide, reaching)
}

export function freedEnds(seen: Doom, into: Doom, lost: readonly LostEnds[], measure: Measure): readonly Write[] {
  const wanted = new Map<Doom, Map<NodeId, NodeId[]>>()
  const want = (doom: Doom, slide: NodeId, ids: readonly NodeId[]) => {
    const slides = wanted.get(doom) ?? new Map<NodeId, NodeId[]>()
    wanted.set(doom, slides)
    slides.set(slide, [...(slides.get(slide) ?? []), ...ids])
  }
  for (const { line } of lost) {
    const read = propOf(seen.nodes.get(line), "geometry")
    const parent = parentOf(into.nodes.get(line))
    const slide = slideOf(seen, line)
    const slideNow = slideOf(into, line)
    if (read?.kind === "line" && slide !== undefined) want(seen, slide, [line, ...nodeEnds(read)])
    if (parent != null && slideNow !== undefined) want(into, slideNow, [parent.id])
  }
  const laid = new Map<Doom, Map<NodeId, ReadonlyMap<NodeId, Box>>>()
  const layout = (doom: Doom, slide: NodeId) => {
    const slides = laid.get(doom) ?? new Map<NodeId, ReadonlyMap<NodeId, Box>>()
    laid.set(doom, slides)
    const ids = wanted.get(doom)?.get(slide)
    const known =
      slides.get(slide) ??
      solveLayout(doom, slide, measure, undefined, ids === undefined ? undefined : endsReached(doom, slide, ids))
    slides.set(slide, known)
    return known
  }
  const freed: Write[] = []
  for (const { line, start, end } of lost) {
    const read = propOf(seen.nodes.get(line), "geometry")
    const now = propOf(into.nodes.get(line), "geometry")
    const was = parentOf(seen.nodes.get(line))
    const parent = parentOf(into.nodes.get(line))
    const slide = slideOf(seen, line)
    const slideNow = slideOf(into, line)
    if (read?.kind !== "line" || now?.kind !== "line" || was == null || parent == null) continue
    if (slide === undefined || slideNow === undefined) continue
    const boxes = layout(seen, slide)
    const route = lineRoute(seen, boxes, was.id, read, line)
    const from = placeOf(seen, () => boxes, was.id)
    const to = invert(placeOf(into, () => layout(into, slideNow), parent.id))
    const point = (at: Point) => {
      const spot = apply(to, apply(from, at))
      return { x: settle(spot.x), y: settle(spot.y) }
    }
    const live = (at: End, lost: NodeId) => "node" in at && at.node !== lost && onDeck(into.nodes, at.node)
    freed.push({
      node: line,
      prop: "geometry",
      value: {
        ...now,
        start: start === null || live(now.start, start) ? now.start : point(route.from),
        end: end === null || live(now.end, end) ? now.end : point(route.to),
      },
    })
  }
  return freed
}

function leftBy(before: Doom, writes: readonly Write[]): { readonly after: Doom; readonly lost: readonly LostEnds[] } {
  const reaching = mayDrawOffDeck(before, writes) || mayBringBack(before, writes)
  if (!reaching && !(mayLeaveDeck(before, writes) && mayHoldLineEnds(before, writes)))
    return { after: before, lost: [] }
  const edit = onTop(before, {
    once: "free-line-ends",
    author: sweeper,
    writes,
  })
  const after = applyBeforeFreeing(before, { ...edit, rev: rev(before.rev + 1) })
  return isRefusal(after) ? { after: before, lost: [] } : { after, lost: lostEnds(before, after.nodes, writes) }
}

export const lostBy = (before: Doom, writes: readonly Write[]): readonly LostEnds[] => leftBy(before, writes).lost

export function freeLineEnds(
  before: Doom,
  writes: readonly Write[],
  measure: Measure,
  seen: Doom = before,
  last: Doom = before,
): readonly Write[] {
  const { after, lost } = leftBy(before, writes)
  if (after === before) return writes
  const losing = new Set(lost.map((each) => each.line))
  const back = paintedBack(last, after, linesBack(before.nodes, after, writes)).filter((each) => !losing.has(each.line))
  const freeing = new Set([...losing, ...back.map((each) => each.line)])
  const freed = [
    ...freedEnds(seen, after, lost, measure),
    ...freedEnds(last, after, back, measure),
    ...paintedEnds(after, writes, measure).filter((write) => !freeing.has(write.node)),
  ]
  if (freed.length === 0) return writes
  const replaced = new Set(freed.map((write) => write.node))
  const kept = writes.filter((write) => write.prop !== "geometry" || !replaced.has(write.node))
  return [...kept, ...freed]
}
