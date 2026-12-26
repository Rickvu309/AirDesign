import { multiplyMatrix, type Resolved } from "@airdesign/doom"
import { type Shadow, shadowsIn } from "./effects.js"
import { by, type Matrix, shapedBy, turnOf } from "./geometry.js"
import type { Now } from "./motion.js"

export type Posed = {
  readonly node: Resolved
  readonly now: Now
  readonly matrix: Matrix
  readonly inside: Matrix
  readonly shadows: { readonly under: readonly Shadow[]; readonly traced: readonly Shadow[] }
}

export function posed(source: Resolved, now: Now, parent: Matrix): Posed {
  const { box: own, fills, strokes, stroke, radius } = source
  const [w, h] = [now.w ?? own.w, now.h ?? own.h]
  const [wider, taller] = [w - own.w, h - own.h]
  const box = { ...own, w, h, x: own.x - wider * now.pivot[0], y: own.y - taller * now.pivot[1] }
  const [left, top] = [wider * now.pin[0], taller * now.pin[1]]
  const { fill, stroke: line, radius: corner } = now
  const node: Resolved = {
    ...source,
    box,
    fills: fill === undefined ? fills : [{ kind: "solid", color: fill, opacity: fills[0]?.opacity ?? 1 }],
    strokes:
      line === undefined || stroke === null
        ? strokes
        : [{ kind: "solid", color: line, opacity: strokes[0]?.opacity ?? 1 }],
    radius: corner === undefined ? radius : [corner, corner, corner, corner],
    clip: source.clip || wider !== 0 || taller !== 0,
  }
  const matrix = multiplyMatrix(
    multiplyMatrix(multiplyMatrix(parent, by(now.x, now.y)), turnOf(box)),
    shapedBy(now, box),
  )
  const origin = own.fit?.origin ?? { x: 0, y: 0 }
  const inside = multiplyMatrix(matrix, by(left - origin.x, top - origin.y - now.scroll))
  return { node, now, matrix, inside, shadows: shadowsIn(node, now.lift) }
}
