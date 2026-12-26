import { type Euler, type InstancedMesh, Matrix4, Vector3 } from "three"
import { circle, clamp, mix, smooth, span } from "../pose/numbers.js"
import { type Random, seeded } from "../pose/noise.js"
import type { Front } from "../photo/front.js"
import type { Body, DropAt, Field } from "./camera.js"
import { side } from "./glass.js"
import type { Beats, Plan } from "./plan.js"

const spreads = { across: 19, down: 14, shown: 14.5, high: 8.2, deep: 60 }
const biggest = 30
const tries = 30
const large = 0.5
const stuckMany = 560
const sprayMany = 260
const opens = 0.24
const never = 1e9

type Free = { readonly at: Vector3; readonly wide: number; readonly seed: number; readonly high: number }
type Stuck = { readonly at: Vector3; readonly wide: number; readonly go: number }
type Spray = {
  readonly out: number
  readonly round: number
  readonly wide: number
  readonly speed: number
  readonly up: number
}
export type Balls = {
  readonly free: readonly Free[]
  readonly stuck: readonly Stuck[]
  readonly spray: readonly Spray[]
}

const clearOf = (
  others: readonly { readonly at: Vector3; readonly wide: number }[],
  at: Vector3,
  wide: number,
  by: number,
) => others.every((other) => other.at.distanceTo(at) > (other.wide + wide) * by)

export const spreadOf = ({ room, down, across }: Field, { half }: Body) => ({
  x: Math.max(half * 1.5 + 5, (spreads.across * across * room * 53) / spreads.shown),
  y: Math.max(spreads.down, (spreads.down * down * room * 53) / spreads.high),
})

function freeOf({ many }: Plan, field: { readonly x: number; readonly y: number }, random: Random): Free[] {
  const wanted = Math.round(many * clamp((field.x * field.y) / (spreads.across * spreads.down), 0.45, 1.4))
  const free: Free[] = []
  for (let tried = 0; free.length < wanted && tried < wanted * tries; tried++) {
    const first = free.length < biggest
    const wide = first
      ? 0.6 + 1.3 * random() ** 1.6
      : free.length < wanted * 0.2
        ? 0.2 + 0.45 * random()
        : 0.035 + 0.17 * random() ** 2
    const z = first ? -18 + 22 * random() : -24 + 36 * random()
    const further = 1 - z / spreads.deep
    const high = field.y * further
    const at = new Vector3((random() * 2 - 1) * field.x * further, (random() * 2 - 1) * high, z)
    if ((wide > 0.3 && z > 9) || !clearOf(free, at, wide, 1.02)) continue
    free.push({ at, wide, seed: random() * 99, high })
  }
  return free
}

function stuckOn(skin: Front, { half, tall }: Body, { burst }: Beats, random: Random): Stuck[] {
  const stuck: Stuck[] = []
  for (let tried = 0; tried < stuckMany; tried++) {
    const high = -0.98 + 1.2 * random() ** 1.3
    const across = Math.sin((random() * 2 - 1) * 1.5)
    const wide = 0.035 + 0.15 * random() ** 2.2
    const [leaves, on] = [random(), random()]
    if (Math.abs(across) < 0.8 && high > -0.55 && high < 0.5) continue
    const met = skin(across * half, (high * tall) / 2)
    if (met === null) continue
    const at = met.at.clone().addScaledVector(met.out, wide * 0.7)
    if (!clearOf(stuck, at, wide, 1.01)) continue
    const goes = Math.abs(across) > 0.7 && leaves < 0.85
    stuck.push({
      at,
      wide,
      go: goes ? burst + 1 + Math.floor(on * 4) + 0.25 * (on * 4 - Math.floor(on * 4)) ** 2 : never,
    })
  }
  return stuck
}

export function ballsOf(plan: Plan, beats: Beats, body: Body, field: Field, skin: Front): Balls {
  const random = seeded(plan.seed)
  return {
    free: freeOf(plan, spreadOf(field, body), random),
    stuck: stuckOn(skin, body, beats, random),
    spray: Array.from({ length: sprayMany }, () => ({
      out: Math.PI * random() ** 0.8,
      round: random() * circle,
      wide: 0.03 + 0.16 * random() ** 2.5,
      speed: 26 + 40 * random(),
      up: random(),
    })),
  }
}

const isLarge = ({ wide }: { readonly wide: number }): boolean => wide > large

export const countsOf = ({ free, stuck, spray }: Balls): readonly [number, number] => {
  const big = free.filter(isLarge).length
  return [big, free.length - big + stuck.length + spray.length + 1]
}

type Held = { readonly at: Vector3; readonly angles: Euler; readonly lean: number }

const around = new Vector3().crossVectors(new Vector3(0, 0, 1), side).normalize()
const above = new Vector3().crossVectors(side, around)

export function floatOf(
  { free, stuck, spray }: Balls,
  { burst, last, early }: Beats,
  { half, tall }: Body,
  { room: back, across: seen }: Field,
  { drop }: Plan,
  second: number,
) {
  const high = tall / 2
  const deep = Math.min(half, 3)
  const [place, spot, dir] = [new Matrix4(), new Vector3(), new Vector3()]
  const turned = new Matrix4()

  const risen = (beat: number) => {
    const from = burst - 1.6 * early
    const slowed = beat < burst ? beat - 0.75 * smooth(span(beat, from, burst)) * (beat - from) : beat
    return (slowed / second) * 4.6
  }

  const low = half > high
  const soft = (value: number) => (value + Math.hypot(value, 1)) / 2

  function freeAt({ at, wide, seed, high: top }: Free, beat: number, lean: number, up: number, boom: number): number {
    const whole = 2 * top
    let y = ((((at.y + up * (1 + 0.012 * at.z) + top) % whole) + whole) % whole) - top
    let x = at.x + 0.22 * Math.sin(beat * 1.1 + seed)
    let z = at.z
    let size = wide
    if (low) {
      const meets = z > -deep - 1 && Math.abs(at.x) < half * 1.15 + wide
      if (meets) size *= 1 - smooth(span(y, -high - 3.5, -high - 1.5))
    } else {
      const which = Math.sign(at.x) || 1
      const axis = -Math.tan(lean) * clamp(y, -high - 3, high + 3)
      const beside = 1 - 0.4 * smooth(span(Math.abs(y), high, high + 3))
      const [clearX, clearZ] = [half + wide + 0.25, deep + wide + 0.25]
      const [out, off] = [soft(which * (x - axis)), Math.max(0.8, Math.abs(z))]
      const far = Math.hypot(out / clearX, off / clearZ)
      const pushed = Math.sqrt(far * far + beside * Math.exp(-((far / 2.2) ** 2))) / far
      z = (Math.sign(z) || 1) * off * pushed
      const room = (half * 1.3 + wide) * smooth(span(z, 0.5, 3)) * beside
      const past = out * pushed
      const reach = Math.max(6, half * 1.2)
      x = axis + which * Math.sqrt(past * past + room * room * Math.exp(-((past / reach) ** 2)))
    }
    if (boom > 0) {
      const out = Math.hypot(x, y)
      const shove = (2.6 * boom * Math.exp(-out / 9) * (z > -12 ? 1 : 0.4)) / Math.max(out, 0.5)
      x *= 1 + shove
      y *= 1 + shove
    }
    spot.set(x, y, z)
    return size
  }

  function sprayAt({ out, round, wide, speed, up }: Spray, since: number, { x, y, z }: DropAt) {
    const flown = since - (out / Math.PI) ** 1.1 * opens
    if (flown <= 0) return 0
    dir
      .copy(side)
      .multiplyScalar(Math.cos(out))
      .addScaledVector(around, Math.sin(out) * Math.cos(round))
      .addScaledVector(above, Math.sin(out) * Math.sin(round))
    const gone = (speed * (1 - Math.exp(-6 * flown))) / 6
    spot.set(x, y, z).addScaledVector(dir, drop * 1.05 + gone * 0.8)
    spot.z = Math.min(spot.z, z + 3.5) - gone * 1.4
    spot.y += (3 + 5 * up) * flown
    const clears = Math.abs(spot.x) < half * 1.7 ? smooth(span(flown, 0.35, 0.7)) : 0
    return wide * smooth(span(flown, 0, 0.03)) * (1 - clears)
  }

  return (meshes: readonly [InstancedMesh, InstancedMesh], beat: number, held: Held, from: DropAt) => {
    const since = (beat - burst) / second
    const boom = since > 0 ? 1 - Math.exp(-since * 5) : 0
    const up = risen(beat) + 5 * boom
    const slots = [0, 0]
    const put = (which: 0 | 1, size: number) => {
      meshes[which].setMatrixAt(slots[which]!++, place.makeScale(size, size, size).setPosition(spot))
    }
    turned.makeRotationFromEuler(held.angles).setPosition(held.at)
    for (const ball of free) {
      put(isLarge(ball) ? 0 : 1, freeAt(ball, beat, held.lean, up, boom))
    }
    for (const { at, wide, go } of stuck) {
      const left = Math.max(0, beat - go) / second
      spot.copy(at)
      spot.x *= 1 + left * 0.6
      spot.z *= 1 + left * 0.3
      spot.applyMatrix4(turned)
      spot.y += (17 * left * left) / (0.3 + left)
      put(1, beat >= burst ? wide : 0)
    }
    for (const one of spray) put(1, sprayAt(one, since, from))
    const climbed = span(beat, last - 2.6, last)
    const near = smooth((climbed - 0.75) * 4)
    spot.set(
      mix(Math.min(half * 1.25, seen * back * 46) + 0.3 * Math.sin(climbed * 9), half * 0.75, near),
      mix(-high * 0.6, high * 0.93, climbed ** 1.3),
      1.6,
    )
    spot.applyMatrix4(turned)
    put(1, beat < last && beat > burst ? 0.42 * smooth(climbed * 4) : 0)
    for (const mesh of meshes) mesh.instanceMatrix.needsUpdate = true
  }
}
