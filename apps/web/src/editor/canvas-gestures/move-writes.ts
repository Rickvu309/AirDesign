import * as doom from "@airdesign/doom"
import { reachOf, snapMove, type Guide, type SnapTargets } from "./snapping"
import {
  type Bounds,
  aroundPlaced,
  invert,
  linear,
  type Placed,
  type Point,
  type SlideGeometry,
} from "@/editing/slide-geometry"

const zero: Point = { x: 0, y: 0 }

export function movable(view: doom.Doom, id: doom.NodeId): boolean {
  const node = view.nodes.get(id)
  if (node === undefined || (node.type !== "frame" && node.type !== "shape")) return false
  if (doom.lockedIn(view, id) || doom.flows(view, id)) return false
  const geometry = doom.propOf(node, "geometry")
  if (geometry?.kind !== "line") return true
  return !("node" in geometry.start && "node" in geometry.end)
}

function parentSpace(geometry: SlideGeometry, placed: Placed, by: Point): Point {
  const parent = placed.parent === null ? undefined : geometry.byId.get(placed.parent)
  return parent === undefined ? by : linear(invert(parent.matrix), by)
}

export function shiftedEnd(end: doom.End, by: Point): doom.End {
  return "node" in end ? end : { x: Math.round(end.x + by.x), y: Math.round(end.y + by.y) }
}

export function moveWrites(
  view: doom.Doom,
  geometry: SlideGeometry,
  ids: readonly doom.NodeId[],
  by: Point,
  under: doom.Doom = view,
): readonly doom.Write[] {
  return ids.flatMap((id): doom.Write[] => {
    const placed = geometry.byId.get(id)
    const node = view.nodes.get(id)
    if (placed === undefined || node === undefined || !movable(view, id)) return []
    const local = parentSpace(geometry, placed, by)
    const line = doom.propOf(node, "geometry")
    if (line?.kind === "line")
      return [
        {
          node: id,
          prop: "geometry",
          value: { ...line, start: shiftedEnd(line.start, local), end: shiftedEnd(line.end, local) },
        },
      ]
    const stored = doom.propOf(node, "box") ?? doom.unfittedBox(placed.node.box)
    const next = { ...stored, x: Math.round(stored.x + local.x), y: Math.round(stored.y + local.y) }
    const now = under === view ? stored : (doom.propOf(under.nodes.get(id), "box") ?? stored)
    return next.x === now.x && next.y === now.y ? [] : [{ node: id, prop: "box", value: next }]
  })
}

type MoveInput = {
  readonly view: doom.Doom
  readonly under?: doom.Doom | undefined
  readonly geometry: SlideGeometry
  readonly ids: readonly doom.NodeId[]
  readonly by: Point
  readonly snap: boolean
  readonly lockAxis: boolean
  readonly scale: number
  readonly size: { readonly w: number; readonly h: number }
}

export type Moved = {
  readonly by: Point
  readonly guides: readonly Guide[]
  readonly writes: readonly doom.Write[]
}

const heldTargets = new WeakMap<SlideGeometry, { readonly key: string; readonly targets: SnapTargets }>()

function targetsFor(input: MoveInput, movers: readonly Placed[]): SnapTargets {
  const key = `${String(input.size.w)}x${String(input.size.h)} ${movers.map((each) => each.id).join(" ")}`
  const held = heldTargets.get(input.geometry)
  if (held?.key === key) return held.targets
  const targets = freshTargets(input, movers)
  heldTargets.set(input.geometry, { key, targets })
  return targets
}

function freshTargets(input: MoveInput, movers: readonly Placed[]): SnapTargets {
  const first = movers[0]!
  const holder = first.parent === null ? undefined : input.geometry.byId.get(first.parent)
  const siblings = holder === undefined ? input.geometry.roots : holder.children
  const moving = new Set(movers.map((each) => each.id))
  return {
    layers: siblings.filter((each) => !moving.has(each.id)).map((each) => each.bounds),
    slide: holder === undefined ? { left: 0, top: 0, right: input.size.w, bottom: input.size.h } : holder.bounds,
  }
}

function shifted(bounds: Bounds, by: Point): Bounds {
  return { left: bounds.left + by.x, top: bounds.top + by.y, right: bounds.right + by.x, bottom: bounds.bottom + by.y }
}

export function axisLocked(by: Point, lock: boolean): Point {
  if (!lock) return by
  return Math.abs(by.x) >= Math.abs(by.y) ? { x: by.x, y: 0 } : { x: 0, y: by.y }
}

export function movedBy(input: MoveInput): Moved {
  const movers = input.ids.filter((id) => movable(input.view, id)).flatMap((id) => input.geometry.byId.get(id) ?? [])
  const start = aroundPlaced(movers)
  if (start === null) return { by: zero, guides: [], writes: [] }
  const free = axisLocked(input.by, input.lockAxis)
  if (!input.snap) {
    const by = { x: Math.round(free.x), y: Math.round(free.y) }
    return { by, guides: [], writes: moveWrites(input.view, input.geometry, input.ids, by, input.under) }
  }
  const snapped = snapMove(
    shifted(start, free),
    targetsFor(input, movers),
    reachOf(input.size.w * input.scale, input.size.w),
  )
  const by = { x: Math.round(snapped.box.left - start.left), y: Math.round(snapped.box.top - start.top) }
  return { by, guides: snapped.guides, writes: moveWrites(input.view, input.geometry, input.ids, by, input.under) }
}
