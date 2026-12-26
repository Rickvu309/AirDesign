import { multiplyMatrix, roundedRectPath, sameValue } from "@airdesign/doom"
import { lay, type Layer, setMatrix, type Sheets, type Tools } from "./brush.js"
import type { filler } from "./fills.js"
import { type Matrix, sightMatrix } from "./geometry.js"
import type { FlatShot } from "./shot.js"

type Room = { readonly width: number; readonly height: number; readonly outer: Matrix }

export function grounder(
  { ground, leaving, size }: FlatShot,
  { path }: Tools,
  pool: Sheets,
  fills: ReturnType<typeof filler>,
) {
  function layGround({ brush, region }: Layer, view: Matrix, own: FlatShot["ground"], room: Room) {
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
      fills.fill(brush, own, path(drawn ? roundedRectPath(w, h, [0, 0, 0, 0]) : far), w, h)
    }
    brush.restore()
  }

  return function paintGround(layer: Layer, view: Matrix, beat: number, room: Room) {
    layGround(layer, view, ground, room)
    if (leaving === undefined || beat >= leaving.to) return
    if (leaving.ground?.kind !== "image" && sameValue(leaving.ground, ground)) return
    const old = pool.take(layer.region)
    const was = multiplyMatrix(room.outer, sightMatrix(leaving.view, room.width, room.height))
    layGround(old, was, leaving.ground, room)
    lay(layer, old, 1 - Math.max(0, (beat - leaving.from) / (leaving.to - leaving.from)))
    pool.give(old)
  }
}
