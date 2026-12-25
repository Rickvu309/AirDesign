import {
  type CubeSketch,
  type Placed,
  type Pose,
  type Quat,
  type Vec,
  about,
  carried,
  closer,
  mix,
  onSlide,
  times,
  toward,
  upright,
} from "@/present/cubes/cube-space"

type Tone = readonly number[]
type Move = {
  readonly from: Pose
  readonly to: Pose
  readonly wait: number
  readonly lasts: number
  readonly lift: Vec
  readonly axis: Vec
  readonly spin: number
  readonly before: Tone
  readonly leaves: boolean
}
type Fall = { speed: [number, number, number]; readonly axis: Vec; spin: number }
type Mote = { pose: Pose; tone: Tone; readonly home: Pose; readonly paint: Tone; move: Move | null; fall: Fall | null }

export type Scene = { readonly sketch: CubeSketch; readonly placed: Placed }
export type Swarm = { readonly scene: Scene; motes: Mote[]; clock: number; lasts: number; loose: number }

export const pace = {
  build: { spread: 0.95, lasts: 0.85 },
  fly: { spread: 0.6, lasts: 1.05 },
  drop: { spread: 0.22, lasts: 0.6 },
  mend: { spread: 0.35, lasts: 0.75 },
  loose: 1.15,
} as const
const [gravity, bounce, drag] = [46, 0.42, 0.7]
const step = 1 / 120
const channels = 255

export const noise = (seed: number) => {
  const value = Math.sin(seed * 12.9898) * 43758.5453
  return value - Math.floor(value)
}

const settling = (share: number) => 1 - (1 - share) ** 4
const crossing = (share: number) => (share < 0.5 ? 4 * share ** 3 : 1 - (2 - 2 * share) ** 3 / 2)

const parsed = new Map<string, readonly number[]>()
export function rgb(hex: string): readonly number[] {
  const known = parsed.get(hex)
  if (known !== undefined) return known
  const made = [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16) / channels)
  parsed.set(hex, made)
  return made
}

const half = 0.5
const homes = ({ sketch }: Scene) =>
  sketch.cubes.map(({ at: [x, y, z], tone }) => ({
    home: { at: [x + half, y + half, z + half] as Vec, turn: upright, size: 1 },
    paint: sketch.tones[tone]!.flatMap(rgb),
  }))

const longest = (motes: readonly Mote[]) =>
  Math.max(0, ...motes.map(({ move }) => (move === null ? 0 : move.wait + move.lasts)))

const axisOf = (seed: number): Vec => [noise(seed) - half, noise(seed + 1) - half, noise(seed + 2) - half]

export function resting(scene: Scene): Swarm {
  const motes = homes(scene).map(({ home, paint }) => ({
    pose: home,
    tone: paint,
    home,
    paint,
    move: null,
    fall: null,
  }))
  return { scene, motes, clock: 0, lasts: 0, loose: 0 }
}

export function building(scene: Scene): Swarm {
  const swarm = resting(scene)
  const [wide, tall] = [0, 1].map((side) => Math.max(1, ...swarm.motes.map(({ home }) => home.at[side as 0 | 1])))
  const reach = scene.sketch.view.away / 3
  for (const [seed, mote] of swarm.motes.entries()) {
    const [x, y, z] = mote.home.at
    const from: Pose = {
      at: [
        x + (noise(seed) - half) * reach * 0.7,
        y + reach * (0.7 + noise(seed + 9) * 0.5),
        z + noise(seed + 5) * reach * half,
      ],
      turn: about(axisOf(seed), noise(seed + 3) * Math.PI),
      size: 0,
    }
    const order = (y / tall!) * 0.6 + (x / wide!) * 0.3 + noise(seed + 7) * 0.1
    mote.pose = from
    mote.move = {
      ...{ from, to: mote.home, wait: order * pace.build.spread, lasts: pace.build.lasts, lift: [0, 0, 0] },
      ...{ axis: axisOf(seed + 4), spin: 0, before: mote.paint, leaves: false },
    }
  }
  swarm.lasts = longest(swarm.motes)
  return swarm
}

const inOrder = <T>(all: readonly T[], where: (each: T) => { readonly x: number; readonly y: number }) =>
  all
    .map((each) => ({ each, ...where(each) }))
    .toSorted((one, two) => one.x - two.x || one.y - two.y)
    .map(({ each }) => each)

export function flying(from: Swarm, scene: Scene): Swarm {
  const old = inOrder(
    from.motes.filter(({ pose }) => pose.size > 0),
    ({ pose }) => onSlide(from.scene.placed, pose.at),
  )
  if (old.length === 0) return building(scene)
  const next = inOrder(homes(scene), ({ home }) => onSlide(scene.placed, home.at))
  const count = Math.max(old.length, next.length)
  const { view } = scene.sketch
  const front = closer(view)
  const shares = Math.max(1, old.length / next.length)
  const motes = Array.from({ length: count }, (_, at): Mote => {
    const start = old[Math.floor((at * old.length) / count)]!
    const { home, paint } = next[Math.floor((at * next.length) / count)]!
    const leaves =
      shares > 1 && at > 0 && Math.floor((at * next.length) / count) === Math.floor(((at - 1) * next.length) / count)
    const pose = carried(start.pose, from.scene.placed, scene.placed)
    const lift = (0.14 + noise(at) * 0.16) * view.away
    return {
      ...{ pose, tone: start.tone, home, paint, fall: null },
      move: {
        ...{ from: pose, to: leaves ? { ...home, size: 0 } : home, before: start.tone, leaves },
        wait: ((at / count) * 0.75 + noise(at + 2) * 0.25) * pace.fly.spread,
        lasts: pace.fly.lasts,
        lift: [front[0] * lift, front[1] * lift + noise(at + 6) * lift * half, front[2] * lift],
        axis: axisOf(at),
        spin: noise(at + 8) > half ? 1 : -1,
      },
    }
  })
  return { scene, motes, clock: 0, lasts: longest(motes), loose: 0 }
}

export function dropping(from: Swarm): Swarm {
  const { away } = from.scene.sketch.view
  const motes = from.motes.map((mote, at): Mote => {
    const [x, y, z] = mote.pose.at
    return {
      ...mote,
      fall: null,
      move: {
        ...{ from: mote.pose, to: { at: [x, y - away * 0.12, z], turn: mote.pose.turn, size: 0 }, before: mote.tone },
        ...{ wait: noise(at) * pace.drop.spread, lasts: pace.drop.lasts, lift: [0, 0, 0] },
        ...{ axis: axisOf(at), spin: 0, leaves: true },
      },
    }
  })
  return { ...from, motes, clock: 0, lasts: longest(motes), loose: 0 }
}

export function burst(swarm: Swarm, from: Vec) {
  const { low, high } = swarm.motes.reduce(
    ({ low, high }, { home }) => ({ low: Math.min(low, home.at[0]), high: Math.max(high, home.at[0]) }),
    { low: Infinity, high: -Infinity },
  )
  const near = Math.max(3, (high - low) / 3)
  const front = closer(swarm.scene.placed.view)
  for (const [at, mote] of swarm.motes.entries()) {
    const apart = mote.pose.at.map((each, side) => each - from[side]!) as [number, number, number]
    const far = Math.hypot(...apart)
    const power = (9 + noise(at) * 9) / (1 + (far / near) ** 2) + 1.5
    const away = apart.map((each, side) => each / (far + 1) + front[side]! * 0.6 + (noise(at + side) - half) * 0.7)
    mote.fall = {
      speed: [away[0]! * power, away[1]! * power + power * (0.6 + noise(at + 4) * 0.6), away[2]! * power],
      axis: axisOf(at),
      spin: power * (noise(at + 5) - half) * 2,
    }
    mote.move = null
  }
  swarm.loose = pace.loose
}

function mend(swarm: Swarm) {
  const tall = Math.max(1, ...swarm.motes.map(({ home }) => home.at[1]))
  for (const [at, mote] of swarm.motes.entries()) {
    mote.fall = null
    mote.move = {
      ...{ from: mote.pose, to: mote.home, before: mote.tone, leaves: false },
      wait: ((mote.home.at[1] / tall) * 0.8 + noise(at) * 0.2) * pace.mend.spread,
      ...{ lasts: pace.mend.lasts, lift: [0, 1 + noise(at + 1) * 2, 0], axis: axisOf(at), spin: 0 },
    }
  }
  swarm.clock = 0
  swarm.lasts = longest(swarm.motes)
}

function tumble(mote: Mote, seconds: number) {
  const fall = mote.fall!
  const { at, turn, size } = mote.pose
  fall.speed[1] -= gravity * seconds
  const next: [number, number, number] = [
    at[0] + fall.speed[0] * seconds,
    at[1] + fall.speed[1] * seconds,
    at[2] + fall.speed[2] * seconds,
  ]
  if (next[1] < size / 2) {
    next[1] = size / 2
    fall.speed = [fall.speed[0] * drag, Math.abs(fall.speed[1]) * bounce, fall.speed[2] * drag]
    fall.spin *= drag
  }
  mote.pose = { at: next, turn: times(about(fall.axis, fall.spin * seconds), turn), size }
}

function travel(mote: Mote, clock: number, flies: boolean) {
  const { from, to, wait, lasts, lift, axis, spin, before } = mote.move!
  const share = Math.min(1, Math.max(0, (clock - wait) / lasts))
  const moved = flies ? crossing(share) : settling(share)
  const over = 4 * moved * (1 - moved)
  const turned = toward(from.turn, to.turn, moved)
  const turn: Quat = spin === 0 ? turned : times(about(axis, Math.PI * 2 * spin * (1 - moved)), turned)
  mote.pose = {
    at: [0, 1, 2].map((side) => mix(from.at[side]!, to.at[side]!, moved) + lift[side]! * over) as unknown as Vec,
    turn,
    size: mix(from.size, to.size, mote.move!.leaves ? share ** 3 : Math.min(1, moved * 1.4)),
  }
  mote.tone = mote.paint.map((each, at) => mix(before[at]!, each, moved))
}

export function advance(swarm: Swarm, seconds: number): boolean {
  if (swarm.loose > 0) {
    for (let left = Math.min(seconds, swarm.loose); left > 0; left -= step)
      for (const mote of swarm.motes) tumble(mote, Math.min(step, left))
    swarm.loose -= seconds
    if (swarm.loose <= 0) mend(swarm)
    return true
  }
  if (swarm.lasts === 0) return false
  swarm.clock += seconds
  const flies = swarm.motes.some(({ move }) => move !== null && move.spin !== 0)
  for (const mote of swarm.motes) if (mote.move !== null) travel(mote, swarm.clock, flies)
  if (swarm.clock < swarm.lasts) return true
  swarm.motes = swarm.motes.filter(({ move }) => move?.leaves !== true)
  for (const mote of swarm.motes) [mote.pose, mote.tone, mote.move] = [mote.home, mote.paint, null]
  swarm.lasts = 0
  return false
}

export function struck(swarm: Swarm, placed: Placed, x: number, y: number): Vec | null {
  let hit: { readonly at: Vec; readonly near: number } | null = null
  for (const { pose } of swarm.motes) {
    const seen = onSlide(placed, pose.at)
    if (Math.hypot(seen.x - x, seen.y - y) > seen.grow * pose.size * 0.85) continue
    if (hit === null || seen.near > hit.near) hit = { at: pose.at, near: seen.near }
  }
  return hit?.at ?? null
}
