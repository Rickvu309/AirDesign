import { identityMatrix, roundedRectPath, sameValue } from "@airdesign/doom"
import { lay, type Layer, setMatrix, type Sheets, type Tools } from "./brush.js"
import type { filler } from "./fills.js"
import { type Matrix, sightMatrix } from "./geometry.js"
import type { FlatShot } from "./shot.js"

export function grounder(
  { ground, leaving, size }: FlatShot,
  { path }: Tools,
  pool: Sheets,
  fills: ReturnType<typeof filler>,
) {
  function layGround({ brush, region }: Layer, view: Matrix, own: FlatShot["ground"]) {
    brush.save()
    brush.setTransform(1, 0, 0, 1, 0, 0)
    brush.fillStyle = "black"
    brush.fillRect(0, 0, region.w, region.h)
    if (own !== null) {
      const { w, h } = own.kind === "image" ? size : region
      setMatrix(brush, own.kind === "image" ? view : identityMatrix, region)
      fills.fill(brush, own, path(roundedRectPath(w, h, [0, 0, 0, 0])), w, h)
    }
    brush.restore()
  }

  return function paintGround(
    layer: Layer,
    view: Matrix,
    beat: number,
    { width, height }: { readonly width: number; readonly height: number },
  ) {
    layGround(layer, view, ground)
    if (leaving === undefined || beat >= leaving.beats) return
    if (leaving.ground?.kind !== "image" && sameValue(leaving.ground, ground)) return
    const old = pool.take(layer.region)
    layGround(old, sightMatrix(leaving.view, width, height), leaving.ground)
    lay(layer, old, 1 - Math.max(0, beat / leaving.beats))
    pool.give(old)
  }
}
