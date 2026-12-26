import type { Timing } from "@airdesign/doom"
import type { CameraKey, FlatShot } from "../shot.js"
import { placeOf, type Where } from "./stand.js"
import { easeOf } from "./tracks.js"
import type { Fault } from "./when.js"

const usualFill = 0.7

export function cameraOf(
  { camera = [] }: Timing,
  { w: wide, h: tall }: FlatShot["size"],
  where: Where,
  faults: Fault[],
): readonly CameraKey[] {
  const keys: CameraKey[] = []
  let sight = { x: wide / 2, y: tall / 2, w: wide, rotate: 0 }
  for (const look of camera.toSorted((one, other) => one.at - other.at)) {
    const end = look.at + (look.at === 0 || look.feel === "cut" ? 0 : (look.for ?? 1))
    let { x, y, w } = sight
    if (look.see !== undefined) {
      const stand = where(look.see, end)
      if (stand === undefined) {
        faults.push({ why: "gone-layer", layer: "", names: look.see })
        continue
      }
      const place = placeOf(stand)
      const across = Math.max(place.w, (place.h * wide) / tall) / (look.fill ?? usualFill)
      w = Math.min(wide, across)
      const inside = (middle: number, half: number, whole: number) => Math.min(whole - half, Math.max(half, middle))
      x = inside(place.x + place.w / 2, w / 2, wide)
      y = inside(place.y + place.h / 2, (w * tall) / wide / 2, tall)
    }
    const next = { x: look.x ?? x, y: look.y ?? y, w: look.w ?? w, rotate: look.rotate ?? sight.rotate }
    if (end > look.at) keys.push({ at: look.at, ...sight, ease: "cut" })
    keys.push({ at: end, ...next, ease: end > look.at ? easeOf(look.feel) : "cut" })
    sight = next
  }
  return keys
}
