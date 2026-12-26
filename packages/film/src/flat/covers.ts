import { multiplyMatrix, type Resolved } from "@airdesign/doom"
import { around, cornersIn, grown, sightMatrix, zoomOf } from "./geometry.js"
import type { Mover } from "./motion.js"
import type { FlatShot } from "./shot.js"
import type { sighterOf } from "./sight.js"
import { foundAt } from "./stood.js"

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
