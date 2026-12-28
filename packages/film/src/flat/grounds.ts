import { multiplyMatrix, roundedRectPath, sameValue } from "@airdesign/doom"
import { lay, type Layer, setMatrix, type Sheets, type Tools } from "./brush.js"
import { square } from "./edges.js"
import type { filler } from "./fills.js"
import { type Matrix, sightMatrix } from "./geometry.js"
import { mover, type When } from "./ground/moving.js"
import type { FlatShot } from "./shot.js"

type Room = { readonly width: number; readonly height: number; readonly outer: Matrix }

export const goesAlong = ({ ground }: FlatShot) =>
  ground?.kind === "image" || (ground?.kind === "moving" && ground.look === "dots")

export function grounder(
  { ground, leaving, size }: FlatShot,
  tools: Tools,
  pool: Sheets,
  fills: ReturnType<typeof filler>,
) {
  const layMoving = mover(tools, pool)

  function layGround(layer: Layer, view: Matrix, own: FlatShot["ground"], when: When, room: Room) {
    const { brush, region } = layer
    if (own?.kind === "moving") {
      layMoving(layer, own, { ...when, ...room, view, tall: size.h })
      return
    }
    brush.save()
    brush.setTransform(1, 0, 0, 1, 0, 0)
    brush.fillStyle = "black"
    brush.fillRect(0, 0, region.w, region.h)
    if (own !== null) {
      const drawn = own.kind === "image"
      const { w, h } = drawn ? size : { w: room.width, h: room.height }
      setMatrix(brush, drawn ? view : room.outer, region)
      const [wide, high] = [w, h].map(String)
      const far = `M-${wide!}-${high!}h${String(w * 3)}v${String(h * 3)}h${String(w * -3)}Z`
      fills.fill(brush, own, tools.path(drawn ? roundedRectPath(w, h, square) : far), { w, h, corners: square })
    }
    brush.restore()
  }

  return function paintGround(layer: Layer, view: Matrix, when: When, room: Room) {
    const { beat } = when
    layGround(layer, view, ground, when, room)
    if (leaving === undefined || beat >= leaving.to) return
    if (leaving.ground?.kind !== "image" && leaving.ground?.kind !== "moving" && sameValue(leaving.ground, ground))
      return
    const old = pool.take(layer.region)
    const was = multiplyMatrix(room.outer, sightMatrix(leaving.view, room.width, room.height))
    const { left } = leaving
    const { open, close, most } = when.during
    const then = { beat: left + beat, during: { open: left + open, close: left + close, most } }
    layGround(old, was, leaving.ground, then, room)
    lay(layer, old, 1 - Math.max(0, (beat - leaving.from) / (leaving.to - leaving.from)))
    pool.give(old)
  }
}
