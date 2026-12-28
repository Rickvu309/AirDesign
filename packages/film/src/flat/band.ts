import { by, type Matrix } from "./geometry.js"
import { multiplyMatrix } from "@airdesign/doom"
import { feelAt } from "./feel.js"
import type { Area, FlatShot } from "./shot.js"
import type { Cut } from "./under.js"

export const wholeArea: Area = { x: 0, y: 0, w: 1, h: 1 }

export function bandIn({ size: { w, h }, band = wholeArea }: Pick<FlatShot, "size" | "band">): Area {
  return { x: band.x * w, y: band.y * h, w: band.w * w, h: band.h * h }
}

export function areaOf({ band, bands }: FlatShot, id: string, beat: number): Area | undefined {
  const own = bands?.[id]
  if (own === undefined || beat >= own.at + own.beats) return band
  const { from, at, beats, ease } = own
  const to = band ?? wholeArea
  const share = Math.min(1, feelAt(ease, Math.max(0, beat - at) / beats))
  const along = (of: keyof Area) => from[of] + (to[of] - from[of]) * share
  return { x: along("x"), y: along("y"), w: Math.max(0, along("w")), h: Math.max(0, along("h")) }
}

export function bandCut({ x, y, w, h }: Area, tall: number, frame: Matrix): Cut {
  return { matrix: multiplyMatrix(frame, by(x, y * tall)), w, h: h * tall, radius: 0, oval: false }
}
