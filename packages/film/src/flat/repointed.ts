import { applyMatrix, invertMatrix, multiplyMatrix } from "@airdesign/doom"
import { type Matrix, zoomOf } from "./geometry.js"
import { isLeft, leftId, moverOf, type Steered } from "./motion.js"
import type { FlatShot, Key } from "./shot.js"
import { foundAt, type Found, pathTo } from "./stood.js"

const flat = 1e-4

type Landed = { readonly was: Found; readonly layer: string; readonly view: Matrix }

export function repointed(shot: FlatShot, steered: Steered, landed: readonly Landed[]): FlatShot["motion"] {
  const mover = moverOf(shot, steered)
  const turned = new Map<string, (key: Key) => Key>()
  for (const { was, layer, view } of landed) {
    const [old, path] = [leftId(was.source.id), pathTo(shot.layers, layer)]
    if (path === null || pathTo(shot.layers, old) !== null) continue
    const { node, matrix } = foundAt(path, mover, 0)
    if (zoomOf(matrix) < flat || node.box.w <= 0 || node.box.h <= 0) continue
    const back = multiplyMatrix(invertMatrix(matrix), multiplyMatrix(view, was.matrix))
    const { w, h } = was.node.box
    turned.set(old, (key) => {
      const { x, y } = applyMatrix(back, { x: key.on!.x * w, y: key.on!.y * h })
      return { ...key, on: { ...key.on!, layer, x: x / node.box.w, y: y / node.box.h } }
    })
  }
  if (turned.size === 0) return shot.motion
  const point = (key: Key) => turned.get(key.on?.layer ?? "")?.(key) ?? key
  return Object.fromEntries(
    Object.entries(shot.motion).map(([id, tracks]) => [
      id,
      isLeft(id) ? tracks.map((track) => ({ ...track, keys: track.keys.map(point) })) : tracks,
    ]),
  )
}
