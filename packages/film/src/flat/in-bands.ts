import { type Resolved, roundedRectPath, sameValue } from "@airdesign/doom"
import { areaOf } from "./band.js"
import { type Layer, setMatrix, type Tools } from "./brush.js"
import type { Matrix } from "./geometry.js"
import type { Mover } from "./motion.js"
import { masked } from "./placed.js"
import { raised } from "./raised.js"
import type { Area, FlatShot } from "./shot.js"

type Room = { readonly width: number; readonly height: number; readonly outer: Matrix }

type Paints = (nodes: readonly Resolved[]) => void

export function inBandsOf(shot: FlatShot, { path }: Tools, mover: Mover) {
  const cuts = shot.band !== undefined || shot.bands !== undefined

  function inBand({ brush, region }: Layer, area: Area, { width, height, outer }: Room, paint: () => void) {
    const [a, b, c, d, e, f] = outer
    const [x, y] = [area.x * width, area.y * height]
    brush.save()
    setMatrix(brush, [a, b, c, d, a * x + c * y + e, b * x + d * y + f], region)
    brush.clip(path(roundedRectPath(area.w * width, area.h * height, [0, 0, 0, 0])))
    brush.setTransform(1, 0, 0, 1, 0, 0)
    paint()
    brush.restore()
  }

  return (layer: Layer, beat: number, room: Room) => (nodes: readonly Resolved[], paint: Paints) => {
    if (!cuts) {
      paint(nodes)
      return
    }
    for (const { mask, nodes: listed } of masked(nodes)) {
      const runs: { readonly area: Area | undefined; readonly nodes: Resolved[] }[] = []
      for (const node of raised(mover, listed, beat)) {
        const area = areaOf(shot, node.id, beat)
        const last = runs.at(-1)
        if (last !== undefined && sameValue(last.area, area)) last.nodes.push(node)
        else runs.push({ area, nodes: [...(mask === null ? [] : [mask]), node] })
      }
      for (const { area, nodes: own } of runs)
        if (area === undefined) paint(own)
        else
          inBand(layer, area, room, () => {
            paint(own)
          })
    }
  }
}
