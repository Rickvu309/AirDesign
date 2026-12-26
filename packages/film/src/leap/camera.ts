import { Vector3 } from "three"
import type { Eye } from "../pose/eye.js"
import { clamp, mix, radians, smooth } from "../pose/numbers.js"
import { bump, type Copies, heightOfEye, jump, land, span } from "./beats.js"
import { halfFilm, type Plan } from "./plan.js"

export function eyeAt(beat: number, played: number, plan: Plan, copies: Copies, ratio: number): Eye {
  const { askew, low, high, zoom, tall, wide, from, to, near, both, full } = plan
  const copied = copies.doublings > 0
  const turning = smooth(span(beat, 0, 5))
  const going = smooth(span(beat, jump - 0.4, land + 0.5))
  const wider = copied ? smooth(clamp(copies.spread(beat) / copies.doublings)) : 0
  const centring = copied ? smooth(span(beat, 5.5, 6.7)) : 0
  const last = smooth(played)
  const el = mix(heightOfEye(beat, low, askew), high, wider) * radians
  const az = mix(-0.2, 0.05, turning)
  const closer = zoom ** wider
  const far =
    closer *
    mix(mix(near, near * 0.94, turning), both, going) *
    (1 + 0.16 * bump(span(beat, jump - 0.3, land + 0.6))) *
    (1 - 0.05 * last) *
    (Math.max(both, full) / both) ** wider
  const home = [mix(from[0], to[0], wide ? 0.42 : 0.3), mix(from[1], to[1], wide ? 0.5 : 0.62)] as const
  const look = new Vector3(
    mix(mix(from[0], home[0], going), to[0], centring),
    mix(mix(0.02, tall * 0.4, going), tall * 0.3, wider) + tall * 0.42 * bump(span(beat, jump - 0.2, land + 0.4)),
    mix(mix(mix(from[1], home[1], going), to[1], centring), to[1] - full * 0.03, wider),
  )
  const away = new Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el))
  const focus = far - mix(0.05, tall * 0.2, turning)
  return {
    at: away.multiplyScalar(far).add(look),
    look,
    up: new Vector3(0, 1, 0),
    degrees: (2 * Math.atan(halfFilm / ratio / closer)) / radians,
    focus,
    step: 1,
    lens: 24 / (mix(6, 11, wider) * focus),
  }
}
