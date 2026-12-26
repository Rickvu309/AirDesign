import { multiplyMatrix } from "@airdesign/doom"
import { around, cornersIn, sightMatrix, zoomOf } from "../geometry.js"
import { moverOf } from "../motion.js"
import { textOf } from "../plan/plan.js"
import { pathsIn } from "../plan/stand.js"
import type { Played } from "../played.js"
import { sighterOf } from "../sight.js"
import { foundAt } from "../stood.js"
import { sizeOf, writtenArea } from "../worded.js"
import { lastBeat } from "./beats.js"

export const still = 0.0015
export const seen = 0.5
const covers = 0.9

export function placesIn({ shot, kept }: Pick<Played, "shot" | "kept">) {
  const mover = moverOf(shot, kept.steered)
  const sightOf = sighterOf(shot, moverOf(shot))
  const paths = pathsIn(shot.layers)
  const tall = shot.size.h / shot.size.w
  const closeAt = (beat: number) => zoomOf(sightMatrix(sightOf(null, beat), 1, tall))
  const standAt = (id: string, beat: number) => {
    const found = foundAt(paths.get(id)!, mover, beat)
    return { found, matrix: multiplyMatrix(sightMatrix(sightOf(found.top, beat), 1, tall), found.matrix) }
  }
  const placeAt = (id: string, beat: number) => {
    const { found, matrix } = standAt(id, beat)
    const { box } = found.node
    const area = found.source.text === null ? { x: 0, y: 0, w: box.w, h: box.h } : writtenArea(found.node)
    const place = around(cornersIn(matrix, area))
    return { ...place, opacity: found.opacity, letter: (zoomOf(matrix) * sizeOf(found.node)) / tall }
  }
  const lookOf = (id: string) => {
    const node = paths.get(id)!.at(-1)!
    const words = textOf(node)
    return words === "" ? JSON.stringify([node.fills, node.geometry]) : words
  }
  return { paths, mover, closeAt, standAt, placeAt, tall, beats: shot.beats, lookOf }
}
export type Places = ReturnType<typeof placesIn>

export function staysIn(now: Places, was: Places): ReadonlyMap<string, string> {
  const stays = new Map<string, string>()
  const shown = (each: Places, beat: number) =>
    [...each.paths.keys()].flatMap((id) => {
      const place = each.placeAt(id, beat)
      const whole = place.w >= covers && place.h >= covers * each.tall
      return place.opacity < seen || whole || place.w <= 0 ? [] : [{ id, place, look: each.lookOf(id) }]
    })
  const left = shown(was, was.beats - lastBeat)
  for (const { id, place, look } of shown(now, 0)) {
    const from = left.find(
      (other) =>
        other.look === look &&
        Math.hypot(
          place.x - other.place.x,
          place.y - other.place.y,
          place.w - other.place.w,
          place.h - other.place.h,
        ) <= still,
    )
    if (from !== undefined) stays.set(id, from.id)
  }
  return stays
}
