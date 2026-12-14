import { mangaFacts as f } from "./facts.js"
import type { Placed } from "./skeleton.js"
import { type Flat, type Vec3, type View, apply, flat, nearness, plus } from "./view.js"

type Row = readonly number[]
export type Last = { readonly upper: readonly Row[]; readonly sole: readonly Row[] }
type Foot = { readonly ankle: Placed; readonly height: number; readonly length: number; readonly girth: number }

const ring = Array.from({ length: f.loftRing }, (_, i) => (i / f.loftRing) * Math.PI * 2)

export function lastPoints(rows: readonly Row[], { ankle, height, length, girth }: Foot, view: View): Flat[] {
  const near = girth * nearness(ankle.at, view)
  return rows.flatMap(([z = 0, top = 0, bottom = 0, wide = 0]) =>
    ring.map((turn) => {
      const y = (top + bottom) / 2 + (Math.sin(turn) * (top - bottom)) / 2
      const local: Vec3 = [Math.cos(turn) * wide * near, y * height, z * length]
      return flat(plus(ankle.at, apply(ankle.turn, local)), view)
    }),
  )
}
