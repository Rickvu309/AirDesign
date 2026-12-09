import { figureFacts as f } from "./facts.js"
import { type Flat, type Point, circle, roundedPlan } from "./camera.js"
import type { Scene, SolidPart, Tone, Triple } from "./scene.js"

export type Range = readonly [number, number]
export type Bounds = readonly [Range, Range, Range]
type Cuts = readonly [readonly [boolean, boolean], readonly [boolean, boolean], readonly [boolean, boolean]]

export type Prism = {
  readonly name: string
  readonly tone: Tone
  readonly part: SolidPart
  readonly by: Triple
  readonly bounds: Bounds
  readonly cuts: Cuts
  readonly ring: readonly Point[]
  readonly along: Point
  readonly footprint: readonly Flat[]
  readonly z0: number
  readonly z1: number
  readonly inset?: readonly Point[]
}

const near = f.slack
const whole: Cuts = [
  [false, false],
  [false, false],
  [false, false],
]

export function offsetsOf(scene: Scene): (group: string) => Triple {
  const { apart } = scene.pose
  const moves = new Map(
    scene.groups.map(({ name, apart: [x, y, z] }) => [name, [x * apart, y * apart, z * apart] as const]),
  )
  return (group) => moves.get(group) ?? [0, 0, 0]
}

function boundsOf(part: SolidPart, [bx, by, bz]: Triple): Bounds {
  const [x, y, z] = [part.at[0] + bx, part.at[1] + by, part.at[2] + bz]
  if (part.kind === "box")
    return [
      [x, x + part.size[0]],
      [y, y + part.size[1]],
      [z, z + part.size[2]],
    ]
  const r = part.radius
  if (part.kind === "cylinder")
    return [
      [x - r, x + r],
      [y - r, y + r],
      [z, z + part.height],
    ]
  return part.axis === "x"
    ? [
        [x, x + part.length],
        [y - r, y + r],
        [z - r, z + r],
      ]
    : [
        [x - r, x + r],
        [y, y + part.length],
        [z - r, z + r],
      ]
}

function clipped(polygon: readonly Flat[], axis: 0 | 1, [low, high]: Range): readonly Flat[] {
  let out = polygon
  for (const [limit, keep] of [
    [low, (value: number) => value >= low - near],
    [high, (value: number) => value <= high + near],
  ] as const) {
    const next: Flat[] = []
    out.forEach((point, at) => {
      const after = out[(at + 1) % out.length]!
      const [inside, afterInside] = [keep(point[axis]), keep(after[axis])]
      if (inside) next.push(point)
      if (inside !== afterInside) {
        const share = (limit - point[axis]) / (after[axis] - point[axis])
        const cut: Flat = [point[0] + (after[0] - point[0]) * share, point[1] + (after[1] - point[1]) * share]
        next.push(axis === 0 ? [limit, cut[1]] : [cut[0], limit])
      }
    })
    out = next
  }
  return out
}

function build(part: SolidPart, by: Triple, name: string, bounds: Bounds, cuts: Cuts): Prism {
  const [[x0, x1], [y0, y1], [z0, z1]] = bounds
  const shared = { name, tone: part.tone, part, by, bounds, cuts }
  if (part.kind === "box") {
    const [ox, oy] = [part.at[0] + by[0], part.at[1] + by[1]]
    const [w, d] = [part.size[0], part.size[1]]
    const plan = clipped(clipped(roundedPlan(ox, oy, w, d, part.round), 0, [x0, x1]), 1, [y0, y1])
    const b = Math.min(part.bevel, w, d)
    const top = z1
    const plain = cuts.every(([low, high]) => !low && !high)
    const inset =
      b > 0 && plain
        ? roundedPlan(ox + b, oy + b, w - 2 * b, d - 2 * b, Math.max(0, part.round - b)).map(([px, py]): Point => [
            px,
            py,
            top,
          ])
        : undefined
    return {
      ...shared,
      ring: plan.map(([px, py]): Point => [px, py, z0]),
      along: [0, 0, z1 - z0],
      footprint: plan,
      z0,
      z1,
      ...(inset === undefined ? {} : { inset }),
    }
  }
  if (part.kind === "cylinder") {
    const plan = circle((x0 + x1) / 2, (y0 + y1) / 2, part.radius, f.circleSteps)
    return {
      ...shared,
      ring: plan.map(([px, py]): Point => [px, py, z0]),
      along: [0, 0, z1 - z0],
      footprint: plan,
      z0,
      z1,
    }
  }
  const r = part.radius
  const round = circle(0, 0, r, f.circleSteps)
  const [cy, cz, cx] = [(y0 + y1) / 2, (z0 + z1) / 2, (x0 + x1) / 2]
  const alongX = part.axis === "x"
  return {
    ...shared,
    ring: round.map(([u, v]): Point => (alongX ? [x0, cy + u, cz + v] : [cx + u, y0, cz + v])),
    along: alongX ? [x1 - x0, 0, 0] : [0, y1 - y0, 0],
    footprint: [
      [x0, y0],
      [x1, y0],
      [x1, y1],
      [x0, y1],
    ],
    z0,
    z1,
  }
}

export const prismsOf = (scene: Scene): readonly Prism[] => {
  const offset = offsetsOf(scene)
  return scene.parts.flatMap((part) => {
    if (part.kind !== "box" && part.kind !== "cylinder" && part.kind !== "rod") return []
    const by = offset(part.group)
    return [build(part, by, part.name, boundsOf(part, by), whole)]
  })
}

export const splitAxes = (part: SolidPart): readonly (0 | 1 | 2)[] =>
  part.kind === "box" ? [0, 1, 2] : part.kind === "cylinder" ? [2] : part.axis === "x" ? [0] : [1]

export function split(prism: Prism, axis: 0 | 1 | 2, at: number, name: string): readonly [Prism, Prism] {
  const range = (low: number, high: number) =>
    prism.bounds.map((each, index) => (index === axis ? [low, high] : each)) as unknown as Bounds
  const cut = (low: boolean, high: boolean) =>
    prism.cuts.map((each, index) => (index === axis ? [low, high] : each)) as unknown as Cuts
  const [low, high] = prism.bounds[axis]
  const [lowCut, highCut] = prism.cuts[axis]
  return [
    build(prism.part, prism.by, prism.name, range(low, at), cut(lowCut, true)),
    build(prism.part, prism.by, name, range(at, high), cut(true, highCut)),
  ]
}

export const isCut = ({ bounds, cuts }: Prism, point: Point) =>
  cuts.some(
    ([low, high], axis) =>
      (low && Math.abs(point[axis]! - bounds[axis]![0]) < near) ||
      (high && Math.abs(point[axis]! - bounds[axis]![1]) < near),
  )

export const holds = ({ bounds }: Prism, point: Point) =>
  bounds.every(([low, high], axis) => point[axis]! >= low - near && point[axis]! <= high + near)
