import { Matrix4, Quaternion, Vector3 } from "three"
import { type Eye, viewDegrees } from "../pose/eye.js"
import { clamp, fract, mix, radians, smooth } from "../pose/numbers.js"
import { type Fall, fallOf, type Lens, rate } from "./fall.js"
import type { Thing } from "./thing.js"

const cover = { from: 14 / rate, long: 9 / rate }
const nearby = 12.5
const mostKept = 3
const span = (value: number, from: number, to: number) => smooth(clamp((value - from) / (to - from)))

const lensAt: Lens = (seconds) => {
  const frame = seconds * rate
  return [1.67, 6.67 - 2.22 * span(frame, 4, 30), -11.1 + 12.8 * span(frame, 2, 40)]
}

export function bakery() {
  const kept = new Map<string, Fall>()
  return (many: number, seed: number, seconds: number): Fall => {
    const key = [many, seed, seconds].join("|")
    const fall = kept.get(key) ?? fallOf({ many, seed, seconds, lens: lensAt })
    kept.delete(key)
    kept.set(key, fall)
    for (const old of kept.keys()) {
      if (kept.size <= mostKept) break
      kept.delete(old)
    }
    return fall
  }
}

type Chosen = { readonly index: number; readonly size: number }

export function flooding(thing: Thing, bake: () => Fall, seconds: number, ratio: number) {
  const { radius, size, width, height, deep } = thing
  const halves = [width / 2 / radius, height / 2 / radius, deep / radius] as const
  const spot = new Float32Array(3)
  const spin = new Float32Array(4)
  const at = new Vector3()
  const turn = new Quaternion()
  const scale = new Vector3()
  const place = new Matrix4()
  const gone = (now: number) => clamp((now - seconds + cover.from) / cover.long)

  function eye(now: number): Eye {
    const frame = now * rate
    const along = span(frame, 4, 34)
    const eyeAt = new Vector3(...lensAt(now)).multiplyScalar(radius)
    const look = new Vector3(mix(0, 0.55, along), mix(59, 9.4, along), mix(-172, -83, along)).multiplyScalar(radius)
    const roll = 0.012 * Math.sin(frame / 7)
    const degrees = viewDegrees(mix(60, 29, span(frame, 0, 24)), ratio)
    const focus = mix(mix(155, 16.7, span(frame, 6, 36)) * radius, stopAt(degrees), smooth(gone(now)))
    return {
      at: eyeAt,
      look,
      up: new Vector3(Math.sin(roll), Math.cos(roll), 0),
      degrees,
      focus,
      step: 1,
      lens: 24 / (8 * focus),
    }
  }

  function stopAt(degrees: number): number {
    const tall = Math.tan((degrees * radians) / 2)
    return Math.max(0.35 * radius, 0.42 * Math.min(height / 2 / tall, width / 2 / tall / ratio))
  }

  function lastOne(now: number) {
    const seen = eye(now)
    const share = smooth(gone(now))
    const ahead = seen.look.clone().sub(seen.at).normalize()
    const right = ahead.clone().cross(seen.up).normalize()
    const up = right.clone().cross(ahead)
    turn.setFromRotationMatrix(place.makeBasis(right, up, ahead.clone().negate()))
    at.copy(seen.at)
      .addScaledVector(ahead, mix(9.4 * radius, stopAt(seen.degrees) + deep, share))
      .addScaledVector(right, mix(1.4, 0.05, share) * radius)
      .addScaledVector(up, mix(5.3, 0.05, share) * radius)
    turn.multiply(new Quaternion().setFromAxisAngle(new Vector3(0.8, 0.5, 0.3).normalize(), 0.9 * (1 - share)))
    return place.compose(at, turn, scale.setScalar(size)).multiply(thing.centred)
  }

  function put(fall: Fall, now: number, index: number) {
    fall.place(now, index, spot, spin)
    turn.set(spin[0]!, spin[1]!, spin[2]!, spin[3]!)
    const { x, y, z, w } = turn
    const reach = Math.hypot(
      2 * (x * y + z * w) * halves[0],
      (1 - 2 * (x * x + z * z)) * halves[1],
      2 * (y * z - x * w) * halves[2],
    )
    const low = clamp(2 - spot[1]!)
    at.set(spot[0]!, spot[1]! + (reach - 1) * low, spot[2]!).multiplyScalar(radius)
    return place.compose(at, turn, scale.setScalar(size * (1 - 0.07 * fract(index * 0.618)))).multiply(thing.centred)
  }

  function choose(fall: Fall, now: number): Chosen[] {
    const lens = lensAt(now)
    const tall = Math.tan((eye(now).degrees * radians) / 2)
    const clear = gone(now) > 0.6 ? 4 : 0
    const chosen: Chosen[] = []
    for (let index = 0; index < fall.many; index++) {
      fall.place(now, index, spot, spin)
      const far = Math.hypot(spot[0]! - lens[0], spot[1]! - lens[1], spot[2]! - lens[2])
      if (far < clear || spot[2]! > lens[2] + 3 || (far > nearby && fall.buried(now, index))) continue
      chosen.push({ index, size: 1 / Math.max(far, 1) / tall })
    }
    return chosen.sort((one, other) => other.size - one.size)
  }

  let chosen: readonly Chosen[] = []
  let covering = false
  return {
    eye,
    open: (now: number) => mix(0.9, 0.26, span(now * rate, 18, 34)),
    pose(now: number, fresh: boolean, give: (place: Matrix4, index: number, size: number) => void) {
      const fall = bake()
      if (fresh) {
        chosen = choose(fall, now)
        covering = gone(now) > 0
      }
      if (covering) give(lastOne(now), fall.many, 1)
      for (const { index, size: seen } of chosen) give(put(fall, now, index), index, seen)
    },
    reach: { at: new Vector3(0, 30, -72).multiplyScalar(radius), radius: 111 * radius },
  }
}
