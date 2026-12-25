import { cubeFacts as f } from "./facts.js"
import type { Cube, Laid, Spot } from "./lay.js"

export type Flat = readonly [number, number]
export type View = {
  readonly centre: Spot
  readonly eye: Spot
  readonly turn: number
  readonly tilt: number
  readonly away: number
  readonly scale: number
  readonly dx: number
  readonly dy: number
}

const radians = Math.PI / f.halfTurn
const half = 1 / 2

const boundsOf = (cubes: readonly Cube[]) =>
  [0, 1, 2].map((side) => {
    const along = cubes.map(({ at }) => at[side]!)
    return [side === 1 ? 0 : Math.min(...along), Math.max(...along) + 1] as const
  }) as unknown as readonly [Flat, Flat, Flat]

export function projected({ centre, turn, tilt, away, scale, dx, dy }: View, [x, y, z]: Spot): Flat {
  const [a, e] = [turn * radians, tilt * radians]
  const [px, py, pz] = [x - centre[0], y - centre[1], z - centre[2]]
  const rx = px * Math.cos(a) - pz * Math.sin(a)
  const rz = px * Math.sin(a) + pz * Math.cos(a)
  const up = py * Math.cos(e) - rz * Math.sin(e)
  const near = py * Math.sin(e) + rz * Math.cos(e)
  const grow = (away / (away - near)) * scale
  return [dx + rx * grow, dy - up * grow]
}

export function viewOf(
  { cubes, tilt }: Pick<Laid, "cubes" | "tilt">,
  turn: number,
  room: { readonly w: number; readonly h: number },
): View {
  const [wide, tall, deep] = boundsOf(cubes)
  const [cx, cy, cz] = [wide, tall, deep].map(([low, high]) => (low + high) * half) as [number, number, number]
  const centre: Spot = [cx, cy, cz]
  const away = f.lens * Math.hypot(...[wide, tall, deep].map(([low, high]) => high - low))
  const [a, e] = [turn * radians, tilt * radians]
  const eye: Spot = [
    cx + away * Math.sin(a) * Math.cos(e),
    cy + away * Math.sin(e),
    cz + away * Math.cos(a) * Math.cos(e),
  ]
  const plain = { centre, eye, turn, tilt, away, scale: 1, dx: 0, dy: 0 }
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity]
  const seen = (spot: Spot) => {
    const [x, y] = projected(plain, spot)
    ;[x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)]
  }
  for (const {
    at: [x, y, z],
  } of cubes)
    for (const [i, j, k] of corners) {
      seen([x + i, y + j, z + k])
      seen([x + i + (y + j) * f.shadowShear, 0, z + k - (y + j) * f.shadowShear])
    }
  const scale = Math.min(room.w / (x1 - x0), room.h / (y1 - y0))
  return { ...plain, scale, dx: (room.w - (x0 + x1) * scale) * half, dy: room.h - y1 * scale }
}

const corners = [0, 1].flatMap((i) => [0, 1].flatMap((j) => [0, 1].map((k) => [i, j, k] as const)))
