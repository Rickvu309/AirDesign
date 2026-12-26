import { isFeel } from "./feel.js"
import type { FlatShot, Track } from "./shot.js"

const sound = (values: readonly unknown[]) =>
  values.every((value) => typeof value !== "number" || Number.isFinite(value))

export function checkFlat({ id, beats, size, motion, camera, same }: FlatShot) {
  const refuse = (reason: string): never => {
    throw new Error(`shot ${id} ${reason}`)
  }
  if (!Number.isFinite(beats)) refuse("has no length")
  if (!(size.w > 0 && size.h > 0 && sound([size.w, size.h]))) refuse("has no size")
  const checkTrack = (layer: string, { keys }: Track) => {
    if (!keys.every((key) => sound(Object.values(key)))) refuse(`moves ${layer} by something that is no number`)
    if (!keys.every(({ ease }) => ease === undefined || isFeel(ease))) refuse(`moves ${layer} with an unknown feel`)
  }
  for (const [layer, tracks] of Object.entries(motion)) for (const track of tracks) checkTrack(layer, track)
  for (const key of camera) {
    const wide = "see" in key ? (key.fill ?? 1) : key.w
    if (!(wide > 0) || !sound(Object.values(key))) refuse("has a camera that sees nothing")
    if (key.ease !== undefined && !isFeel(key.ease)) refuse("moves its camera with an unknown feel")
  }
  if (same === undefined) return
  if (!(same.beats > 0 && same.beats <= beats)) refuse("carries on for longer than it lasts, or for no time")
  if (!isFeel(same.ease)) refuse("carries on with an unknown feel")
}
