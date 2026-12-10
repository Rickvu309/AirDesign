import type { NodeId, Rect } from "../model/index.js"
import { bottom, right, union } from "./layout-rects.js"

export type BandFix =
  | { readonly kind: "box"; readonly boxes: readonly Resized[] }
  | { readonly kind: "move"; readonly nodes: readonly NodeId[]; readonly by: number; readonly to: number }
  | { readonly kind: "draw"; readonly from: Rect; readonly box: Rect }
  | { readonly kind: "put"; readonly box: Rect }

export type Resized = { readonly node: NodeId; readonly box: Rect }

export type EmptyBand = {
  readonly code: "empty-band"
  readonly node: NodeId
  readonly empty: Rect
  readonly fix: BandFix
}

export type Item = {
  readonly id: NodeId
  readonly rects: readonly Rect[]
  readonly block: boolean
  readonly marks: number
  readonly frame?: Rect
}

export type Room = {
  readonly body: Rect
  readonly band: number
  readonly slack: number
  readonly spare?: (node: NodeId, box: Rect) => number
}

const whole = ({ x, y, w, h }: Rect): Rect => ({
  x: Math.round(x),
  y: Math.round(y),
  w: Math.round(w),
  h: Math.round(h),
})

const pinned = 3
const blocksGrown = 3

export function emptyOf(rects: readonly Rect[], { body, band }: Room): Rect | null {
  const held = union(rects)
  if (held === null) return null
  const above = held.y - body.y
  const below = bottom(body) - bottom(held)
  if (below >= band && pinned * Math.max(0, above) <= below) return { x: held.x, y: bottom(held), w: held.w, h: below }
  if (above >= band && pinned * Math.max(0, below) <= above) return { x: held.x, y: body.y, w: held.w, h: above }
  return null
}

function grown(rect: Rect, others: readonly Rect[], { body, slack }: Room): Rect {
  const across = others.filter((o) => o.x < right(rect) && rect.x < right(o))
  const below = across.filter((o) => o.y >= bottom(rect)).map((o) => o.y - slack)
  const above = across.filter((o) => bottom(o) <= rect.y).map((o) => bottom(o) + slack)
  const b = Math.max(bottom(rect), Math.min(bottom(body) - slack, ...below))
  const y = Math.min(rect.y, Math.max(body.y, ...above))
  return whole({ x: rect.x, y, w: rect.w, h: b - y })
}

function scaled(rect: Rect, from: Rect, to: Rect): Rect {
  const sx = from.w > 0 ? to.w / from.w : 1
  const sy = from.h > 0 ? to.h / from.h : 1
  return { x: to.x + (rect.x - from.x) * sx, y: to.y + (rect.y - from.y) * sy, w: rect.w * sx, h: rect.h * sy }
}

const drawnFrom = 3

function rowsOf(rects: readonly Rect[]): number {
  let rows = 0
  let reach = Number.NEGATIVE_INFINITY
  for (const rect of rects.toSorted((a, b) => a.y - b.y)) {
    if (rect.y >= reach) rows += 1
    reach = Math.max(reach, bottom(rect))
  }
  return rows
}

function fixOf(items: readonly Item[], empty: Rect, room: Room): BandFix {
  const all = items.flatMap(({ rects }) => rects)
  const held = union(all)!
  const low = empty.y > held.y
  const facing = (rect: Rect) => (low ? bottom(rect) >= bottom(held) - room.slack : rect.y <= held.y + room.slack)
  const front = items.filter(({ rects }) => rects.some(facing))
  if (front.length <= blocksGrown && front.every(({ block }) => block)) {
    const others = items.flatMap((each) => (front.includes(each) ? [] : each.rects))
    const boxes = front.map(({ id, rects, frame = rects[0]! }) => ({
      frame,
      node: id,
      box: grown(frame, others, room),
    }))
    const held = boxes.some(
      ({ frame, box }) => bottom(box) - bottom(frame) < room.slack && frame.y - box.y < room.slack,
    )
    if (held || boxes.some(({ node, box }) => (room.spare?.(node, box) ?? 0) > room.slack))
      return { kind: "put", box: whole(empty) }
    if (emptyOf([...others, ...boxes.map(({ box }) => box)], room) === null)
      return { kind: "box", boxes: boxes.map(({ node, box }) => ({ node, box })) }
  }
  if (items.reduce((sum, { marks }) => sum + marks, 0) >= drawnFrom || rowsOf(all) >= drawnFrom) {
    const box = grown(held, [], room)
    if (
      emptyOf(
        all.map((rect) => scaled(rect, held, box)),
        room,
      ) === null
    )
      return { kind: "draw", from: whole(held), box }
  }
  const by = Math.round(room.body.y + room.body.h / 2 - (held.y + held.h / 2))
  if (
    emptyOf(
      all.map((rect) => ({ ...rect, y: rect.y + by })),
      room,
    ) === null
  )
    return { kind: "move", nodes: items.map(({ id }) => id), by, to: Math.round(held.y + by) }
  return { kind: "put", box: whole(empty) }
}

export function emptyBand(slide: NodeId, items: readonly Item[], room: Room): EmptyBand | null {
  const empty = emptyOf(
    items.flatMap(({ rects }) => rects),
    room,
  )
  if (empty === null) return null
  return { code: "empty-band", node: slide, empty: whole(empty), fix: fixOf(items, empty, room) }
}
