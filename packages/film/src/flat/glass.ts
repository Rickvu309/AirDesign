import type { Resolved } from "@airdesign/doom"
import { lay, type Layer, setMatrix, type Sheets, type Tools } from "./brush.js"
import { radiusOf, type shadower } from "./effects.js"
import { around, cornersIn, grown, joined, type Matrix, shared, zoomOf } from "./geometry.js"

type Over = { readonly layer: Layer; readonly under?: readonly Layer[] }

export const glazed = (source: Resolved): boolean =>
  radiusOf(source, "backgroundBlur") > 0 || source.children.some(glazed)

export function backdrops({ path }: Tools, pool: Sheets, shades: ReturnType<typeof shadower>) {
  return function paintBackdrop({ layer, under = [] }: Over, node: Resolved, matrix: Matrix, shape: string) {
    const radius = radiusOf(node, "backgroundBlur") / 2
    if (radius <= 0) return
    const spread = radius * zoomOf(matrix)
    const wide = shared(around(cornersIn(matrix, { x: 0, y: 0, w: node.box.w, h: node.box.h })), layer.region)
    if (wide.w === 0) return
    const beneath = [...under, layer]
    const taken = pool.take(shared(grown(wide, spread * 3), beneath.map(({ region }) => region).reduce(joined)))
    for (const each of beneath) lay(taken, each)
    const soft = shades.soften(taken, spread)
    const { brush, region } = layer
    brush.save()
    setMatrix(brush, matrix, region)
    brush.clip(path(shape))
    lay(layer, soft)
    brush.restore()
    pool.give(soft)
  }
}
