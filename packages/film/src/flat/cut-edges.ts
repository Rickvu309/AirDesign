import { identityMatrix, multiplyMatrix } from "@airdesign/doom"
import { type Brush, lay, type Layer, type Region, setMatrix, type Sheets, type Tools } from "./brush.js"
import { type Corners, cutsCleanly, outsideOf, type Size } from "./edges.js"
import { type At, type Drawing, type filmer, inGroup } from "./filmed.js"
import { grown, type Matrix, shared } from "./geometry.js"
import type { Way } from "./smear.js"

type Edge = {
  readonly own: Way | null
  readonly reach: Region
  readonly matrix: Matrix
  readonly d: string
  readonly box: Size
  readonly corners: Corners | null
  readonly uncovered?: (brush: Brush) => void
}

export function cutter(film: ReturnType<typeof filmer>, { path }: Tools, pool: Sheets, hasty: () => boolean) {
  return function cut(at: At, edge: Edge, draw: Drawing) {
    const { layer, way: _, ...rest } = at
    const { own, reach, matrix, d, box, corners, uncovered } = edge
    const into = ({ brush, region }: Layer, before: Matrix) => {
      setMatrix(brush, multiplyMatrix(before, matrix), region)
      uncovered?.(brush)
    }
    if (own === null || film.rests(own, reach)) {
      const { brush, region } = layer
      const [a, b, c, e, x, y] = matrix
      if (hasty() || cutsCleanly([a, b, c, e, x - region.x, y - region.y], box, corners, region)) {
        brush.save()
        into(layer, identityMatrix)
        brush.clip(path(d))
        draw(at)
        brush.restore()
        return
      }
      const area = shared(grown(reach, 1), region)
      if (area.w === 0) return
      const group = pool.take(area)
      group.brush.save()
      into(group, identityMatrix)
      draw(inGroup(at, group))
      group.brush.restore()
      setMatrix(group.brush, matrix, area)
      group.brush.fillStyle = "black"
      group.brush.globalCompositeOperation = corners === null ? "destination-in" : "destination-out"
      if (corners === null) group.brush.fill(path(d))
      else group.brush.fill(path(outsideOf(d)), "evenodd")
      lay(layer, group, brush.globalAlpha)
      pool.give(group)
      return
    }
    const [group, hole] = [pool.take(layer.region), pool.take(layer.region)]
    film.smeared({ ...rest, layer: hole, matrix: identityMatrix }, own, reach, (each) => {
      each.layer.brush.save()
      into(each.layer, each.matrix)
      each.layer.brush.fillStyle = "black"
      each.layer.brush.fill(path(d))
      each.layer.brush.restore()
    })
    draw(inGroup(at, group))
    group.brush.globalCompositeOperation = "destination-in"
    lay(group, hole)
    lay(layer, group, layer.brush.globalAlpha)
    pool.give(group)
    pool.give(hole)
  }
}
