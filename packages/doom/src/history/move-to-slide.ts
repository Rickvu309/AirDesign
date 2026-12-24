import { wrapRotation } from "../model/index.js"
import type { Node, Doom, Write } from "../model/index.js"
import {
  boxOf,
  childrenOf,
  deckNode,
  descendantsOf,
  isLaidOut,
  isLive,
  lockedIn,
  parentOf,
  propOf,
  upFrom,
} from "../model/index.js"
import type { End, Geometry } from "../model/index.js"
import type { NodeId } from "../model/index.js"
import { type Matrix, apply, contentMatrix, fitShift, identity, invert, multiply } from "../model/index.js"
import { type OrderKey, orderKeyBetween } from "../model/index.js"
import { type Landings, worldMatrix } from "./replant.js"
import { isRefusal, type Refusal } from "../model/index.js"
import type { Box, Point } from "../model/index.js"

type MoveOptions = {
  readonly boxes?: ReadonlyMap<NodeId, Box>
  readonly after?: NodeId | null
}

const fieldRefusal = (
  field: string,
  expect: NonNullable<Refusal["expect"]>,
  node?: NodeId,
  refused: Refusal["refused"] = "shape",
): Refusal => ({
  refused,
  field,
  fault: "form",
  expect,
  ...(node === undefined ? {} : { node }),
})

const missing = (node: NodeId, field: string): Refusal => ({ refused: "missing", node, field })

function rootsOf(view: Doom, ids: readonly NodeId[]): readonly Node[] | Refusal {
  if (ids.length === 0) return fieldRefusal("nodes", { code: "move-nodes" })
  const unique = [...new Set(ids)]
  const nodes: Node[] = []
  for (const id of unique) {
    const node = view.nodes.get(id)
    if (!isLive(node)) return missing(id, "node")
    if (node.type !== "frame" && node.type !== "shape") return fieldRefusal("node", { code: "layer" }, id)
    nodes.push(node)
  }
  const covered = new Set<NodeId>()
  for (const node of nodes) for (const child of descendantsOf(view, node.id)) covered.add(child.id)
  const roots = nodes.filter((node) => !covered.has(node.id))
  for (const node of roots) {
    if (lockedIn(view, node.id)) return fieldRefusal("node", { code: "unlocked-layer" }, node.id)
  }
  return roots
}

function resolvedLandings(view: Doom, boxes: ReadonlyMap<NodeId, Box> | undefined): Landings {
  const landings = new Map<NodeId, { box: Box }>()
  if (boxes === undefined) return landings
  for (const [id, box] of boxes) {
    const node = view.nodes.get(id)
    if (node?.type === "frame" || node?.type === "shape") landings.set(id, { box })
  }
  return landings
}

function slideTurn(view: Doom, id: NodeId, boxes: ReadonlyMap<NodeId, Box> | undefined): number {
  let turn = 0
  for (const at of upFrom(view.nodes, id)) {
    if (at.type === "slide" || at.type === "deck" || at.type === "slideRow") break
    turn += boxOf(at, boxes).rotation
  }
  return wrapRotation(turn)
}

function paintedAnchor(
  view: Doom,
  roots: readonly Node[],
  boxes: ReadonlyMap<NodeId, Box> | undefined,
  landings: Landings,
  home: Matrix,
): Point {
  let x = Number.POSITIVE_INFINITY
  let y = Number.POSITIVE_INFINITY
  for (const node of roots) {
    const box = boxOf(node, boxes)
    const matrix = multiply(home, worldMatrix(view, node.id, landings))
    for (const corner of [
      { x: 0, y: 0 },
      { x: box.w, y: 0 },
      { x: 0, y: box.h },
      { x: box.w, y: box.h },
    ]) {
      const at = apply(matrix, corner)
      x = Math.min(x, at.x)
      y = Math.min(y, at.y)
    }
  }
  return { x, y }
}

function namedEnd(end: End): NodeId | undefined {
  return "node" in end ? end.node : undefined
}

function joinedLines(view: Doom, moving: ReadonlySet<NodeId>): readonly NodeId[] {
  const extra: NodeId[] = []
  for (const node of view.nodes.values()) {
    if (!isLive(node) || moving.has(node.id)) continue
    const geometry = propOf(node, "geometry")
    if (geometry?.kind !== "line" || lockedIn(view, node.id)) continue
    const named = [geometry.start, geometry.end].flatMap((end) => {
      const id = namedEnd(end)
      return id === undefined ? [] : [id]
    })
    if (named.length === 2 && named.every((id) => moving.has(id))) extra.push(node.id)
  }
  return extra
}

function inOrder(view: Doom, ids: readonly NodeId[]): readonly NodeId[] {
  const want = new Set(ids)
  const found: NodeId[] = []
  const walk = (id: NodeId): void => {
    if (want.has(id)) found.push(id)
    for (const child of childrenOf(view, id)) walk(child.id)
  }
  const deck = deckNode(view)
  if (deck !== undefined) walk(deck.id)
  for (const id of ids) if (!found.includes(id)) found.push(id)
  return found
}

function sameEnd(left: End, right: End): boolean {
  if ("node" in left && "node" in right)
    return left.node === right.node && left.site === right.site && left.along === right.along
  if (!("node" in left) && !("node" in right)) return left.x === right.x && left.y === right.y
  return false
}

function shiftEnd(end: End, matrix: Matrix, delta: Point): End {
  if ("node" in end) return end
  const spot = apply(matrix, end)
  return { x: Math.round(spot.x + delta.x), y: Math.round(spot.y + delta.y) }
}

function insideMatrix(view: Doom, holder: Node | undefined, landings: Landings): Matrix {
  if (holder === undefined || holder.type === "slide" || holder.type === "deck" || holder.type === "slideRow")
    return identity
  const matrix = worldMatrix(view, holder.id, landings)
  const box = landings.get(holder.id)?.box
  return box === undefined ? matrix : contentMatrix(matrix, box)
}

function movedLine(view: Doom, node: Node, landings: Landings, home: Matrix, delta: Point): Geometry | undefined {
  const geometry = propOf(node, "geometry")
  if (geometry?.kind !== "line") return undefined
  const parent = parentOf(node)
  const holder = parent == null ? undefined : view.nodes.get(parent.id)
  const matrix = multiply(home, insideMatrix(view, holder, landings))
  const start = shiftEnd(geometry.start, matrix, delta)
  const end = shiftEnd(geometry.end, matrix, delta)
  if (sameEnd(start, geometry.start) && sameEnd(end, geometry.end)) return undefined
  return { ...geometry, start, end }
}

function placedBox(
  view: Doom,
  node: Node,
  boxes: ReadonlyMap<NodeId, Box> | undefined,
  landings: Landings,
  home: Matrix,
  turn: number,
  delta: Point,
): Box {
  const local = boxOf(node, boxes)
  const center = apply(multiply(home, worldMatrix(view, node.id, landings)), { x: local.w / 2, y: local.h / 2 })
  const { fit, ...box } = local
  const rotation = wrapRotation(slideTurn(view, node.id, boxes) - turn)
  const shift = fitShift({ ...box, rotation }, fit)
  return {
    ...box,
    x: Math.round(center.x + delta.x - local.w / 2 - shift.x),
    y: Math.round(center.y + delta.y - local.h / 2 - shift.y),
    rotation,
  }
}

function sameBox(stored: Box | undefined, next: Box): boolean {
  return (
    stored !== undefined &&
    stored.x === next.x &&
    stored.y === next.y &&
    stored.w === next.w &&
    stored.h === next.h &&
    stored.rotation === next.rotation &&
    stored.flipH === next.flipH &&
    stored.flipV === next.flipV
  )
}

function keysAt(
  view: Doom,
  slide: NodeId,
  ordered: readonly NodeId[],
  after: NodeId | null,
): readonly OrderKey[] | Refusal {
  if (after !== null && ordered.includes(after)) return fieldRefusal("after", { code: "after-sibling" }, after)
  const leaving = new Set(ordered)
  const siblings = childrenOf(view, slide).filter((node) => !leaving.has(node.id))
  const index = after === null ? -1 : siblings.findIndex((node) => node.id === after)
  if (after !== null && index < 0) return missing(after, "after")
  const keyOf = (node: Node | undefined): OrderKey | null => parentOf(node)?.at ?? null
  const low = index < 0 ? null : keyOf(siblings[index])
  const next = keyOf(siblings[index + 1])
  const high = low !== null && next !== null && low >= next ? null : next
  const keys: OrderKey[] = []
  let before: OrderKey | null = low
  for (let made = 0; made < ordered.length; made += 1) {
    before = orderKeyBetween(before, high)
    keys.push(before)
  }
  return keys
}

function placedAfter(
  view: Doom,
  slide: NodeId,
  ordered: readonly NodeId[],
  after: NodeId | null | undefined,
): NodeId | null {
  if (after !== undefined) return after
  const leaving = new Set(ordered)
  return (
    childrenOf(view, slide)
      .filter((node) => !leaving.has(node.id))
      .at(-1)?.id ?? null
  )
}

type Moved = { readonly writes: readonly Write[]; readonly moved: readonly NodeId[] }

export function moveInto(
  view: Doom,
  ids: readonly NodeId[],
  into: NodeId,
  at: Partial<Point>,
  options: MoveOptions = {},
): Moved | Refusal {
  const target = view.nodes.get(into)
  if (!isLive(target)) return missing(into, "parent")
  if (target.type !== "slide" && target.type !== "frame")
    return fieldRefusal("parent", { code: "slide-or-frame" }, into)
  const roots = rootsOf(view, ids)
  if (isRefusal(roots)) return roots
  const above = new Set([...upFrom(view.nodes, into)].map((node) => node.id))
  const around = roots.find((node) => above.has(node.id))
  if (around !== undefined) return { refused: "cycle", node: around.id, field: "parent" }
  const flowing = target.type === "frame" && isLaidOut(target)
  if (flowing && (at.x !== undefined || at.y !== undefined)) return fieldRefusal("box", { code: "layout-places" }, into)
  const boxes = options.boxes
  const landings = resolvedLandings(view, boxes)
  const home = invert(insideMatrix(view, target, landings))
  const turn = target.type === "slide" ? 0 : slideTurn(view, into, boxes)
  const corner = paintedAnchor(view, roots, boxes, landings, home)
  const delta = { x: (at.x ?? corner.x) - corner.x, y: (at.y ?? corner.y) - corner.y }
  const moving = new Set<NodeId>(roots.map((node) => node.id))
  for (const node of roots) for (const child of descendantsOf(view, node.id)) moving.add(child.id)
  const ordered = inOrder(view, [...roots.map((node) => node.id), ...joinedLines(view, moving)])
  const after = placedAfter(view, into, ordered, options.after)
  const keys = keysAt(view, into, ordered, after)
  if (isRefusal(keys)) return keys
  const writes: Write[] = []
  for (const [index, id] of ordered.entries()) {
    const key = keys[index]
    const node = view.nodes.get(id)
    if (key === undefined || !isLive(node)) continue
    const parent = parentOf(node)
    if (parent?.id !== into || parent.at !== key)
      writes.push({ node: id, prop: "parent", value: { id: into, at: key } })
    if (flowing && parent?.id === into) continue
    const box = placedBox(view, node, boxes, landings, home, turn, delta)
    if (!sameBox(propOf(node, "box"), box)) writes.push({ node: id, prop: "box", value: box })
    const line = movedLine(view, node, landings, home, delta)
    if (line !== undefined) writes.push({ node: id, prop: "geometry", value: line })
  }
  return { writes, moved: ordered }
}

export function moveToSlide(
  view: Doom,
  ids: readonly NodeId[],
  slide: NodeId,
  at: Point,
  options: MoveOptions = {},
): Moved | Refusal {
  if (!Number.isFinite(at.x) || !Number.isFinite(at.y)) return fieldRefusal("box", { code: "slide-place" })
  const target = view.nodes.get(slide)
  if (isLive(target) && target.type !== "slide") return fieldRefusal("parent", { code: "slide" }, slide)
  return moveInto(view, ids, slide, at, options)
}
