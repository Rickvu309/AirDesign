import { clamp, lerp, toward } from "../curves"
import type { Pointer, Theatre } from "../house/theatre"
import type { Reel } from "../reel"

type Aim = { readonly x: number; readonly y: number; readonly z: number }
export type Spotlight = { power: number; chase: boolean; wants: (() => Aim) | undefined }

export function lightSpot(reel: Reel, { lamps, view, half, tall }: Theatre, pointer: Pointer): Spotlight {
  const spot: Spotlight = { power: 0, chase: true, wants: undefined }
  const rest = { x: 0, y: tall ? 3.3 : 2.75, z: 0 }
  const aim = lamps.uKeyAim.value.set(rest.x, rest.y, rest.z)
  lamps.uCone.value = tall ? 0.15 : 0.19
  const own = (time: number): Aim => {
    if (!spot.chase) return rest
    if (!pointer.moved) return { ...rest, x: reel.still ? 0 : Math.sin(time * 0.6) * 0.22 }
    return {
      x: ((pointer.x / view.w) * 2 - 1) * half * 0.9,
      y: lerp(4.4, 1.3, clamp(pointer.y / view.h / 0.75)),
      z: 0,
    }
  }
  reel.frame((dt, time) => {
    const to = spot.wants?.() ?? own(time)
    const ease = reel.still ? 1 : toward(4.2, dt)
    aim.set(lerp(aim.x, to.x, ease), lerp(aim.y, to.y, ease), lerp(aim.z, to.z, ease))
    const strength = spot.power * (reel.still ? 1 : 1 + Math.sin(time * 31) * 0.008)
    lamps.uKey.value.setRGB(strength, 0.93 * strength, 0.82 * strength)
  })
  return spot
}
