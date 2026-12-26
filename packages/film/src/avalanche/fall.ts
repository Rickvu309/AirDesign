import { clamp, dice, mix } from "../pose/numbers.js"

export const rate = 24
export const wall = { bend: 133, foot: -61, columns: 80, rows: 34, lean: 36 } as const
export type Lens = (seconds: number) => readonly [x: number, y: number, z: number]
type Plan = { readonly many: number; readonly seed: number; readonly seconds: number; readonly lens: Lens }
export type Fall = {
  readonly many: number
  readonly buried: (seconds: number, index: number) => boolean
  readonly place: (seconds: number, index: number, at: Float32Array, turn: Float32Array) => void
}

const substeps = 10
const rounds = 3
const gravity = 270
const drag = 0.01
const fastest = 190
const halfWide = 110
const lensRadius = 2.15
const cell = 2
const slots = 1 << 17
const around = Array.from({ length: 27 }, (_, at) => [
  (at % 3) - 1,
  (Math.floor(at / 3) % 3) - 1,
  Math.floor(at / 9) - 1,
])
const steps = around.map(([x, y, z]) => (x! * 73856093 + y! * 19349663 + z! * 83492791) | 0)

const slotOf = (x: number, y: number, z: number) =>
  Math.floor(x / cell) * 73856093 + Math.floor(y / cell) * 19349663 + Math.floor(z / cell) * 83492791

function rolling(x: number, y: number): number {
  return 0.5 + 0.25 * Math.sin(x * 9.1 + 1.7 * Math.sin(y * 4.3 + 0.6)) + 0.25 * Math.sin(y * 7.7 - x * 5.2 + 2.1)
}

export function fallOf({ many, seed, seconds, lens }: Plan): Fall {
  const frames = Math.ceil(seconds * rate) + 1
  const step = 1 / rate / substeps
  const { bend, foot, rows, lean } = wall
  const columns = Math.min(wall.columns, Math.ceil(Math.sqrt((many * wall.columns) / rows)))
  const layers = Math.max(1, Math.round(many / columns / rows))
  const places = new Float32Array(many * 3)
  const speeds = new Float32Array(many * 3)
  const next = new Float32Array(many * 3)
  const spins = new Float32Array(many * 3)
  const turns = new Float32Array(many * 4)
  const free = new Float32Array(many)
  const heads = new Int32Array(slots)
  const chain = new Int32Array(many)
  const homes = new Int32Array(many)
  const kept = { places: new Float32Array(many * 3 * frames), turns: new Float32Array(many * 4 * frames) }
  const deep = new Uint8Array(many * frames)

  for (let index = 0; index < many; index++) {
    const roll = (salt: number) => dice(index + seed * 13.7, salt)
    const column = index % columns
    const layer = Math.floor(index / columns) % layers
    const row = Math.floor(index / (columns * layers))
    const angle = (lean * Math.PI) / 180 + (row * 2.06) / (bend - 1) + (layer % 2) * 0.008
    const out = bend - 1 - layer * 2
    const [across, up] = [column / columns - 0.5, row / rows]
    places[index * 3] = (column - (columns - 1) / 2 + 0.5 * (layer % 2)) * 2.08 + (roll(1) - 0.5) * 0.03
    places[index * 3 + 1] = bend - Math.cos(angle) * out
    places[index * 3 + 2] = foot - Math.sin(angle) * out
    speeds[index * 3] = (roll(2) - 0.5) * 30
    speeds[index * 3 + 1] = roll(3) ** 2 * 26
    speeds[index * 3 + 2] = roll(4) ** 3 * 90
    turns[index * 4 + 3] = 1
    const held = 1 + 14.4 * Math.max(0, Math.abs(across + 0.06) - 0.08) + 5 * up + 5 * rolling(across + seed, up)
    free[index] = (held + roll(5) * 1.4) / rate
  }

  function sort(from: Float32Array) {
    heads.fill(-1)
    for (let index = 0; index < many; index++) {
      const home = slotOf(from[index * 3]!, from[index * 3 + 1]!, from[index * 3 + 2]!) | 0
      homes[index] = home
      const slot = home & (slots - 1)
      chain[index] = heads[slot]!
      heads[slot] = index
    }
  }

  function push(index: number) {
    const o = index * 3
    const home = homes[index]!
    for (const each of steps)
      for (let other = heads[(home + each) & (slots - 1)]!; other >= 0; other = chain[other]!) {
        if (other <= index) continue
        const u = other * 3
        const x = next[u]! - next[o]!
        const y = next[u + 1]! - next[o + 1]!
        const z = next[u + 2]! - next[o + 2]!
        const squared = x * x + y * y + z * z
        if (squared >= 4 || squared < 1e-9) continue
        const far = Math.sqrt(squared)
        const by = ((2 - far) / far) * 0.45
        next[o]! -= x * by
        next[o + 1]! -= y * by
        next[o + 2]! -= z * by
        next[u]! += x * by
        next[u + 1]! += y * by
        next[u + 2]! += z * by
      }
  }

  function keepIn(o: number, eye: readonly [number, number, number]) {
    const [x, y, z] = [next[o]! - eye[0], next[o + 1]! - eye[1], next[o + 2]! - eye[2]]
    const far = Math.sqrt(x * x + y * y + z * z) || 1
    if (far < lensRadius) {
      next[o] = eye[0] + (x * lensRadius) / far
      next[o + 1] = eye[1] + (y * lensRadius) / far
      next[o + 2] = eye[2] + (z * lensRadius) / far
    }
    if (next[o + 1]! < 1) next[o + 1] = 1
    if (next[o + 2]! < foot && next[o + 1]! < bend) {
      const [back, up] = [next[o + 2]! - foot, next[o + 1]! - bend]
      const out = Math.sqrt(back * back + up * up)
      if (out > bend - 1) {
        next[o + 2] = foot + (back * (bend - 1)) / out
        next[o + 1] = bend + (up * (bend - 1)) / out
      }
    }
    next[o] = clamp(next[o]!, -halfWide, halfWide)
  }

  function roll(index: number, fell: number) {
    const o = index * 3
    if (places[o + 1]! <= 1.001) {
      if (fell < -14) speeds[o + 1] = -fell * 0.38
      const slow = 1 - 0.35 * step
      speeds[o]! *= slow
      speeds[o + 2]! *= slow
      spins[o] = speeds[o + 2]!
      spins[o + 1]! *= 0.98
      spins[o + 2] = -speeds[o]!
    } else {
      const grip = 1.6 * step
      spins[o]! += (speeds[o + 2]! - spins[o]!) * grip
      spins[o + 2]! += (-speeds[o]! - spins[o + 2]!) * grip
    }
    const speed = Math.hypot(speeds[o]!, speeds[o + 1]!, speeds[o + 2]!)
    if (speed > fastest) for (let side = 0; side < 3; side++) speeds[o + side]! *= fastest / speed
    const q = index * 4
    const [wx, wy, wz] = [(spins[o]! * step) / 2, (spins[o + 1]! * step) / 2, (spins[o + 2]! * step) / 2]
    const [a, b, c, s] = [turns[q]!, turns[q + 1]!, turns[q + 2]!, turns[q + 3]!]
    const [A, B, C, S] = [
      a + wx * s + wy * c - wz * b,
      b + wy * s + wz * a - wx * c,
      c + wz * s + wx * b - wy * a,
      s - wx * a - wy * b - wz * c,
    ]
    const long = Math.sqrt(A * A + B * B + C * C + S * S)
    turns[q] = A / long
    turns[q + 1] = B / long
    turns[q + 2] = C / long
    turns[q + 3] = S / long
  }

  function advance(now: number) {
    const eye = lens(now)
    const then = now + step
    const slow = 1 - drag * step
    for (let index = 0; index < many; index++) {
      const o = index * 3
      const loose = then >= free[index]!
      if (loose) speeds[o + 1]! -= gravity * step
      for (let side = 0; side < 3; side++) {
        if (loose) speeds[o + side]! *= slow
        next[o + side] = places[o + side]! + (loose ? speeds[o + side]! * step : 0)
      }
    }
    sort(next)
    for (let round = 0; round < rounds; round++)
      for (let index = 0; index < many; index++) {
        push(index)
        keepIn(index * 3, eye)
      }
    for (let index = 0; index < many; index++) {
      if (then < free[index]!) continue
      const o = index * 3
      const fell = speeds[o + 1]!
      for (let side = 0; side < 3; side++) {
        speeds[o + side] = (next[o + side]! - places[o + side]!) / step
        places[o + side] = next[o + side]!
      }
      roll(index, fell)
    }
  }

  function bury(frame: number) {
    sort(places)
    for (let index = 0; index < many; index++) {
      const o = index * 3
      let [near, over] = [0, 0]
      for (const each of steps)
        for (let other = heads[(homes[index]! + each) & (slots - 1)]!; other >= 0; other = chain[other]!) {
          if (other === index) continue
          const x = places[other * 3]! - places[o]!
          const y = places[other * 3 + 1]! - places[o + 1]!
          const z = places[other * 3 + 2]! - places[o + 2]!
          if (x * x + y * y + z * z > 5.06) continue
          near++
          if (y > 0.9) over++
        }
      if (near >= 9 && over >= 3) deep[frame * many + index] = 1
    }
  }

  for (let frame = 0; frame < frames; frame++) {
    kept.places.set(places, frame * many * 3)
    kept.turns.set(turns, frame * many * 4)
    if (frame > 0) bury(frame)
    if (frame < frames - 1) for (let part = 0; part < substeps; part++) advance((frame + part / substeps) / rate)
  }

  const frameAt = (seconds: number) => clamp(seconds * rate, 0, frames - 1.001)
  return {
    many,
    buried(at, index) {
      const frame = Math.floor(frameAt(at))
      return (deep[frame * many + index]! & deep[(frame + 1) * many + index]!) === 1
    },
    place(at, index, out, turn) {
      const frame = Math.floor(frameAt(at))
      const share = frameAt(at) - frame
      const o = (frame * many + index) * 3
      for (let side = 0; side < 3; side++)
        out[side] = mix(kept.places[o + side]!, kept.places[o + many * 3 + side]!, share)
      const q = (frame * many + index) * 4
      const u = q + many * 4
      let same = 0
      for (let side = 0; side < 4; side++) same += kept.turns[q + side]! * kept.turns[u + side]!
      let long = 0
      for (let side = 0; side < 4; side++) {
        turn[side] = kept.turns[q + side]! * (1 - share) + kept.turns[u + side]! * share * Math.sign(same || 1)
        long += turn[side]! ** 2
      }
      for (let side = 0; side < 4; side++) turn[side]! /= Math.sqrt(long)
    },
  }
}
