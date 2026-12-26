import { isFeel } from "./feel.js"
import type { Carry, FlatShot, Track } from "./shot.js"

const sound = (values: readonly unknown[]) =>
  values.every((value) => typeof value !== "number" || Number.isFinite(value))

export function checkFlat({ id, beats, size, motion, camera, same, join, out = [] }: FlatShot) {
  const refuse = (reason: string): never => {
    throw new Error(`shot ${id} ${reason}`)
  }
  if (!Number.isFinite(beats)) refuse("has no length")
  if (!(size.w > 0 && size.h > 0 && sound([size.w, size.h]))) refuse("has no size")
  const checkTrack = (layer: string, { keys }: Track) => {
    if (!keys.every(({ on, ...key }) => sound([...Object.values(key), on?.x, on?.y, ...(on?.own ?? [])])))
      refuse(`moves ${layer} by something that is no number`)
    if (!keys.every(({ ease }) => ease === undefined || isFeel(ease))) refuse(`moves ${layer} with an unknown feel`)
  }
  for (const { layer, from, to = from } of out)
    if (!sound([from, to]) || to < from) refuse(`takes ${layer} out of its frame at no real time`)
  for (const [layer, tracks] of Object.entries(motion)) for (const track of tracks) checkTrack(layer, track)
  for (const key of camera) {
    const wide = "see" in key ? (key.fill ?? 1) : key.w
    if (!(wide > 0) || !sound(Object.values(key))) refuse("has a camera that sees nothing")
    if (key.ease !== undefined && !isFeel(key.ease)) refuse("moves its camera with an unknown feel")
  }
  if (join !== undefined) {
    if (!(join.beats > 0 && Number.isFinite(join.beats))) refuse("has a join that has no length")
    if (!isFeel(join.ease)) refuse("joins with an unknown feel")
  }
  if (same === undefined) return
  const usual: Partial<Carry["pairs"][number]> = {}
  for (const { at = 0, beats: long = same.beats, ease = same.ease } of [usual, ...same.pairs]) {
    if (!(at >= 0 && long > 0 && at + long <= beats)) refuse("carries on for longer than it lasts, or for no time")
    if (!isFeel(ease)) refuse("carries on with an unknown feel")
  }
}
