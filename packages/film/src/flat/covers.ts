import { multiplyMatrix, type Resolved } from "@airdesign/doom"
import type { Region } from "./brush.js"
import { around, cornersIn, grown, joined, type Matrix, sightMatrix, zoomOf } from "./geometry.js"
import type { Mover } from "./motion.js"
import type { FlatShot } from "./shot.js"
import type { sighterOf } from "./sight.js"
import { posed } from "./posed.js"
import { type Found, foundAt } from "./stood.js"

export function seenArea(
  { size }: FlatShot,
  mover: Mover,
  looks: ReturnType<typeof sighterOf>,
  path: readonly Resolved[],
  beat: number,
) {
  const { node, matrix, top } = foundAt(path, mover, beat)
  const view = sightMatrix(looks(top, beat), size.w, size.h)
  return around(cornersIn(multiplyMatrix(view, matrix), { x: 0, y: 0, w: node.box.w, h: node.box.h }))
}

export function coversAll(
  shot: FlatShot,
  mover: Mover,
  looks: ReturnType<typeof sighterOf>,
  path: readonly Resolved[],
  beat: number,
) {
  const { node, now, opacity, matrix } = foundAt(path, mover, beat)
  const { geometry, fills, radius } = node
  const solid = fills.some((fill) => fill.kind === "solid" && fill.opacity >= 1)
  const straight = Math.abs(matrix[1]) + Math.abs(matrix[2]) < 1e-4
  if (
    path.length > 1 ||
    (geometry !== null && geometry.kind !== "rect") ||
    !solid ||
    opacity < 1 ||
    now.body < 1 ||
    now.reveal < 1 ||
    !straight
  )
    return false
  const { x, y, w, h } = grown(seenArea(shot, mover, looks, path, beat), -0.3 * Math.max(...radius) * zoomOf(matrix))
  const { size } = shot
  return x <= 0.5 && y <= 0.5 && x + w >= size.w - 0.5 && y + h >= size.h - 0.5
}

export function overhang(
  { source, inside, matrix, node: { box, clip } }: Found,
  {
    mover,
    view,
    beat,
    out,
  }: {
    readonly mover: Mover
    readonly beat: number
    readonly view: Matrix
    readonly out: readonly string[]
  },
): number {
  const seen: Region[] = []
  const visit = (nodes: readonly Resolved[], parent: Matrix, cut: boolean) => {
    for (const child of nodes) {
      const free = !cut || out.includes(child.id)
      const now = mover.now(child.id, beat)
      if (child.opacity * now.opacity <= 0) continue
      const one = posed(child, now, parent)
      const { w, h } = one.node.box
      if (free) seen.push(around(cornersIn(multiplyMatrix(view, one.matrix), { x: 0, y: 0, w, h })))
      visit(child.children, one.inside, !free || child.clip)
    }
  }
  const own = around(cornersIn(multiplyMatrix(view, matrix), { x: 0, y: 0, w: box.w, h: box.h }))
  visit(source.children, inside, clip)
  const all = seen.reduce(joined, own)
  return Math.max(own.x - all.x, own.y - all.y, all.x + all.w - own.x - own.w, all.y + all.h - own.y - own.h)
}
