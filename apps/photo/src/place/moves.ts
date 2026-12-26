import type { Vector } from "./camera.ts"
import type { Space } from "./space.ts"
import { bump, type Spot } from "./spots.ts"
import { filledBy, type Look } from "./view.ts"

export const moves = ["still", "closer", "found", "rise"] as const
export type Move = (typeof moves)[number]
export type Key = Look & { readonly at: number }

type Window = { readonly across: number; readonly down: number; readonly wide: number }
type Stood = { readonly across: number; readonly down: number; readonly wide: number; readonly high: number }

const edge = 0.015
const steps: Readonly<Record<Move, readonly number[]>> = {
  still: [0],
  closer: [0, 1],
  found: [0, 0.22, 0.66, 1],
  rise: [0, 0.18, 0.7, 1],
}

const held = (value: number, least: number, most: number) =>
  least > most ? (least + most) / 2 : Math.min(most, Math.max(least, value))

export function windowOf({ focal, wide, high, right, up, ahead }: Space, { look, mm }: Look): Window {
  const [x, y, z] = look
  const deep = -(x * right[2] + y * up[2] - z * ahead[2])
  return {
    across: 0.5 + ((x * right[0] + y * up[0] - z * ahead[0]) / deep) * (focal / wide),
    down: 0.5 - ((x * right[1] + y * up[1] - z * ahead[1]) / deep) * (focal / high),
    wide: (36 / mm) * (focal / wide),
  }
}

function lookAt({ focal, wide, high, right, up, ahead }: Space, window: Window, far: number): Look {
  const x = ((window.across - 0.5) * wide) / focal
  const y = ((0.5 - window.down) * high) / focal
  const long = far / Math.hypot(x, y, 1)
  const look: Vector = [
    (right[0] * x + right[1] * y - right[2]) * long,
    (up[0] * x + up[1] * y - up[2]) * long,
    -(ahead[0] * x + ahead[1] * y - ahead[2]) * long,
  ]
  return { eye: [0, 0, 0], look, mm: (36 * focal) / wide / window.wide }
}

function starts(move: Move, end: Window, { across, down, wide, high }: Stood, tall: number): Window {
  if (move === "closer") return end
  if (move === "rise") {
    const share = held(Math.max(0.42 * end.wide, wide * 1.7), 0, end.wide * 0.7)
    return { across, down: down - (0.1 * share) / tall, wide: share }
  }
  const side = across > 0.5 ? -1 : 1
  const room = (side < 0 ? across : 1 - across) - wide / 2 - edge
  const share = Math.min(end.wide * 0.52, Math.max(end.wide * 0.34, room * 0.88))
  return { across: across + side * (wide / 2 + share * 0.62), down: down - high * 0.42, wide: share }
}

function ends(move: Move, end: Window, { across, down, wide, high }: Stood, tall: number): Window {
  if (move !== "closer") return end
  const share = held(Math.max(end.wide * 0.74, wide * 1.4, high * 1.12 * tall), 0, end.wide)
  return { across: (across * 2 + end.across) / 3, down: down - high * 0.46, wide: share }
}

const leaned = 0.15
const eyeOver = 1.5

const mixed = (one: Vector, other: Vector, share: number): Vector => [
  one[0] + (other[0] - one[0]) * share,
  one[1] + (other[1] - one[1]) * share,
  one[2] + (other[2] - one[2]) * share,
]

const goneAt = (at: number) => (at === 0 || at === 1 ? at : 1 - bump(at, 0.55))

function walked(space: Space, view: Look, move: Move, spot: Spot, tall: number, ratio: number): readonly Key[] {
  const [x, y, z] = view.look
  const flat = Math.hypot(x - view.eye[0], z - view.eye[2])
  const aside = Math.tan(0.24) * (spot.across > 0.5 ? -1 : 1)
  const startsAt = (much: number): Look => {
    if (move === "closer") return { ...view, eye: mixed(view.eye, [0, 0, 0], 0.35 * much), mm: view.mm * 0.96 }
    if (move === "rise")
      return { ...view, look: [x, y + (spot.at[1] + tall * 0.1 - y) * much, z], mm: view.mm * (1 + 0.5 * much) }
    const [awayX, awayZ] = [-(z - view.eye[2]) * aside * much, (x - view.eye[0]) * aside * much]
    return { ...view, look: [x + awayX, y + flat * 0.01, z + awayZ], mm: view.mm * (1 + 0.45 * much) }
  }
  const start = [1, 0.6, 0.3].map(startsAt).find((look) => filledBy(space, look, ratio, spot.at[1]) > 0.93)
  if (start === undefined) return [{ ...view, at: 0 }]
  return steps[move].map((at) => ({
    at,
    eye: mixed(start.eye, view.eye, goneAt(at)),
    look: mixed(start.look, view.look, goneAt(at)),
    mm: start.mm * (view.mm / start.mm) ** goneAt(at),
  }))
}

export type Standing = {
  readonly view: Look
  readonly spot: Spot
  readonly tall: number
  readonly wide: number
  readonly high: number
}

export function keysOf(space: Space, standing: Standing, ratio: number, move: Move): readonly Key[] {
  const { view, spot } = standing
  if (move === "still") return [{ ...view, at: 0 }]
  if (Math.hypot(...view.eye) > 1e-6) return walked(space, view, move, spot, standing.tall, ratio)
  const stood = { across: spot.across, down: spot.down, wide: standing.wide, high: standing.high }
  const shape = space.high / space.wide
  const whole = windowOf(space, view)
  const inside = ({ across, down, wide }: Window): Window => {
    const halfHigh = wide / ratio / shape / 2
    return {
      wide,
      across: held(across, wide / 2 + edge, 1 - wide / 2 - edge),
      down: held(down, halfHigh + edge, 1 - halfHigh - edge),
    }
  }
  const from = inside(starts(move, whole, stood, ratio * shape))
  const to = ends(move, whole, stood, ratio * shape)
  const last = move === "closer" ? inside(to) : to
  const far = Math.hypot(...view.look)
  const much = (leaned * -spot.at[1]) / eyeOver
  const lean = from.across < last.across ? much : -much
  return steps[move].map((at) => {
    const gone = goneAt(at)
    const between = (one: number, other: number) => one + (other - one) * gone
    const window = {
      across: between(from.across, last.across),
      down: between(from.down, last.down),
      wide: from.wide * (last.wide / from.wide) ** gone,
    }
    const eye: Vector = move === "closer" ? [0, 0, -much * 1.5 * gone] : [lean * (1 - gone), 0, 0]
    return { ...lookAt(space, window, far), eye, at }
  })
}
