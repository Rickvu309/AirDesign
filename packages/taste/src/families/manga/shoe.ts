import { counts } from "../../tree/index.js"
import { mangaFacts as f } from "./facts.js"
import type { Placed } from "./skeleton.js"
import { type Flat, type Vec3, type View, apply, flat, nearness, plus, project } from "./view.js"

const s = counts({
  under: 0.9,
  heel: 0.2,
  wide: 0.17,
  seen: 0.28,
  samples: 16,
})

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

export function soleSeen(ankle: Placed, view: View): boolean {
  const down = apply(ankle.turn, [0, -1, 0])
  return project(plus(ankle.at, down), view)[2] > project(ankle.at, view)[2] + s.seen
}

export function soleOval({ ankle, height, length, girth }: Foot, view: View): Flat[] {
  const drop = -height * s.under
  const centre = plus(ankle.at, apply(ankle.turn, [0, drop, length * f.middle]))
  const heel = plus(ankle.at, apply(ankle.turn, [0, drop, -length * s.heel]))
  const toe = plus(ankle.at, apply(ankle.turn, [0, drop, length]))
  const side = plus(ankle.at, apply(ankle.turn, [girth * s.wide, drop, length * f.middle]))
  const seen = [centre, heel, toe, side].map((point) => flat(point, view))
  const [at, back, front] = [seen[0]!, seen[1]!, seen[2]!]
  const out = seen[seen.length - 1]!
  const major: Flat = [(front[0] - back[0]) / 2, (front[1] - back[1]) / 2]
  const minor: Flat = [out[0] - at[0], out[1] - at[1]]
  return Array.from({ length: s.samples }, (_, i) => {
    const turn = (i / s.samples) * Math.PI * 2
    const [c, sine] = [Math.cos(turn), Math.sin(turn)]
    return [at[0] + major[0] * c + minor[0] * sine, at[1] + major[1] * c + minor[1] * sine] as Flat
  })
}
