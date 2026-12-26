import { Vector3 } from "three"
import { circle, mix, smooth } from "../pose/numbers.js"
import { along, awayAt, type Room, span } from "./hang.js"
import { noise, seeded } from "../pose/noise.js"

export const threads = { long: 620, wide: 110 }

export function clothOf(room: Room) {
  const { plan, tall, half, come, stop } = room
  const random = seeded(plan.seed)
  const phase = Array.from({ length: 6 }, () => random() * circle)
  const [first, second, third, fourth, fifth, sixth] = phase as [number, number, number, number, number, number]
  const width = plan.piece * tall
  const dome = Math.min(half + 0.9, tall * 0.42)
  const top = tall * 0.5 + 0.7
  const drop = tall * 1.08 - dome
  const covers = plan.arrives === "cover"
  const pull = stop - come
  const places = new Float32Array((threads.long + 1) * (threads.wide + 1) * 3)
  const [middle, next, ahead, across, face] = Array.from({ length: 5 }, () => new Vector3()) as [
    Vector3,
    Vector3,
    Vector3,
    Vector3,
    Vector3,
  ]
  const up = new Vector3(0, 1, 0)
  const drapes = new Vector3()

  function drape(share: number, high: number, time: number): Vector3 {
    const angle = (share - 0.5) * 4.4
    const over = Math.min(1, high / 0.34)
    const fall = Math.max(0, (high - 0.34) / 0.66)
    const round = Math.sin((over * Math.PI) / 2)
    const at = angle + 0.34 * noise(angle * 1.1, third, 0.35 * fall) + 0.02 * Math.sin(time * 1.6 + angle * 3)
    const folds = Math.abs(Math.sin(at * 4.6 + first)) * (0.7 + 0.5 * noise(at * 1.3, second, 1))
    const small = 0.35 * Math.abs(Math.sin(at * 11 + fourth + 0.5 * fall)) * fall
    const fold = (0.3 * round ** 6 + 2.1 * fall ** 1.35) * (folds + small - 0.35)
    return drapes.set(
      Math.sin(angle) * ((half + 0.9 + 0.5 * fall ** 1.5) * round + fold),
      top - dome * (1 - Math.cos((over * Math.PI) / 2)) - drop * fall - 0.5 * fall * noise(angle * 1.5, 4, fifth),
      Math.cos(angle) * ((3 + 0.9 * fall ** 1.5) * round + 1.5 * fold),
    )
  }

  function pose(time: number, since: number) {
    const lag = 0.3 * awayAt(room, time) - 1.7 * since - 2.4 * since * since
    for (let thread = 0; thread <= threads.long; thread++) {
      const share = thread / threads.long
      const u = 1.12 * share - 0.06 - lag
      const from = 0.42 * (1 - share)
      const off = covers ? smooth(span(time, come + from * pull, come + (from + 0.5) * pull)) : 1
      const lift = Math.sin(Math.PI * off) * 3.5
      along(room, { u: Math.max(0.001, u), out: 1.4, up: 0 }, middle)
      along(room, { u: Math.max(0.001, u) + 0.006, out: 1.4, up: 0 }, next)
      ahead.copy(next).sub(middle).normalize()
      if (u < 0.001) middle.addScaledVector(ahead, (u - 0.001) * 45)
      const lean = 0.35 + 0.9 * noise(share * 2.4 + first, time * 0.25, 1) + 0.6 * share
      const open = 0.42 + 0.58 * smooth(span(share, 0, 0.3)) + 0.35 * noise(share * 3.1, second, time * 0.3)
      across.copy(up).addScaledVector(ahead, -up.dot(ahead)).normalize().applyAxisAngle(ahead, lean)
      face.crossVectors(ahead, across).normalize()
      const deep = (1.35 - 0.55 * open) * width * 0.07
      const held = smooth(span(share, -0.02, 0.09))
      for (let row = 0; row <= threads.wide; row++) {
        const v = row / threads.wide - 0.5
        const at = v * 10.5 + 4.16 * noise(share * 3 + third, v * 1.2, time * 0.4)
        const fold =
          Math.sin(at + fourth) +
          0.45 * Math.sin(at * 2.13 + fifth + 5 * share) +
          0.2 * Math.sin(at * 4.1 + sixth - 9 * share)
        const wave = 1.5 * noise(share * 4.2, v * 1.7 + second, time * 0.5) * (0.4 + Math.abs(v))
        const hem = 0.05 * width * Math.abs(v) * smooth(span(Math.abs(v), 0.28, 0.5))
        const ripple = hem * Math.sin(share * 60 + 3 * noise(share * 8, v * 3, 2))
        const out = (deep * fold + wave) * held + ripple
        const side = v * width * open + deep * 0.55 * Math.cos(at + fourth)
        next.copy(middle).addScaledVector(across, side).addScaledVector(face, out)
        if (off < 1) {
          const { x, y, z } = drape(share, 0.5 - v, time)
          next.set(mix(x, next.x, off), mix(y, next.y, off) + lift, mix(z, next.z, off) + lift * 0.8)
        }
        next.toArray(places, (row * (threads.long + 1) + thread) * 3)
      }
    }
  }
  return { places, pose }
}
