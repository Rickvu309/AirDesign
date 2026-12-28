import { multiplyMatrix, type Resolved, scalePath } from "@airdesign/doom"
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

export const countParts = ({ node: { fills, strokes, text, children, effects }, shadows: { under } }: Posed) =>
  fills.length + strokes.length + (text === null ? 0 : 1) + children.length + effects.length + under.length

const spare = 1

const holds = ({ w, h }: Resolved["box"], inner: Resolved["box"]) =>
  inner.x >= -spare && inner.y >= -spare && inner.x + inner.w <= w + spare && inner.y + inner.h <= h + spare

function stretched(geometry: Resolved["geometry"], wide: number, tall: number): Resolved["geometry"] {
  if (geometry?.kind === "path") {
    const scaled = (d: string) => scalePath(d, wide, tall).d
    const { more } = geometry
    return { ...geometry, d: scaled(geometry.d), ...(more === undefined ? {} : { more: more.map(scaled) }) }
  }
  if (geometry?.kind !== "line") return geometry
  const placed = ({ x, y }: { readonly x: number; readonly y: number }) => ({ x: x * wide, y: y * tall })
  const { from, to, points } = geometry
  return { ...geometry, from: placed(from), to: placed(to), points: points.map(placed) }
}

export function posed(source: Resolved, now: Now, parent: Matrix): Posed {
  const { box: own, fills, strokes, stroke, radius } = source
  const [w, h] = [now.w ?? own.w, now.h ?? own.h]
  const [wider, taller] = [w - own.w, h - own.h]
  const box = { ...own, w, h, x: own.x - wider * now.pivot[0], y: own.y - taller * now.pivot[1] }
  const [left, top] = [wider * now.pin[0], taller * now.pin[1]]
  const reshaped = own.w > 0 && own.h > 0 && (wider !== 0 || taller !== 0)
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
    geometry: reshaped ? stretched(source.geometry, w / own.w, h / own.h) : source.geometry,
    clip:
      source.clip || ((wider !== 0 || taller !== 0) && source.children.every(({ box: inner }) => holds(own, inner))),
  }
  const matrix = multiplyMatrix(
    multiplyMatrix(multiplyMatrix(parent, by(now.x, now.y)), turnOf(box)),
    shapedBy(now, box),
  )
  const origin = own.fit?.origin ?? { x: 0, y: 0 }
  const inside = multiplyMatrix(matrix, by(left - origin.x, top - origin.y - now.scroll))
  return { node, now, matrix, inside, shadows: shadowsIn(node, now.lift) }
}
