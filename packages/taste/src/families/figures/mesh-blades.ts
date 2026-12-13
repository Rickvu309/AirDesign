import { counts } from "../../tree/index.js"
import type { Point } from "./camera.js"
import { figureFacts } from "./facts.js"
import { type Shape, amount, count, ring, segmentsOf, wall } from "./mesh-machine-kit.js"
import {
  type Emit,
  type Vertex,
  cross,
  dot3,
  face,
  meshFacts,
  quad,
  radiansPer,
  refuse,
  sub,
  unit,
} from "./mesh-math.js"

export const bladeFields = [
  "count",
  "hub",
  "tip",
  "chord",
  "taper",
  "pitch",
  "twist",
  "camber",
  "thickness",
  "sweep",
  "shroud",
  "arc",
  "segments",
]

const bladeFacts = counts({
  mostBlades: 200,
  segments: 16,
  fewestRows: 2,
  rowTwist: 6,
  mostRows: 16,
  embed: 0.02,
  leastTaper: 0.2,
  mostTaper: 3,
  mostPitch: 75,
  mostTip: 85,
  mostTwist: 80,
  mostCamber: 0.15,
  camberAt: 0.4,
  leastThickness: 0.02,
  mostThickness: 0.3,
  mostSweep: 45,
  ringSegments: 96,
  ringMargin: 0.1,
  fullTurn: 360,
  a0: 0.2969,
  a1: 0.126,
  a2: 0.3516,
  a3: 0.2843,
  a4: 0.1036,
  thicknessScale: 5,
  tenths: 10,
  usualThickness: 0.1,
  step: 0.1,
  ringFaces: 8,
  quadFaces: 4,
  leastCos: 0.1,
})

const naca = (u: number, t: number) =>
  bladeFacts.thicknessScale *
  t *
  (bladeFacts.a0 * Math.sqrt(u) - u * (bladeFacts.a1 + u * (bladeFacts.a2 - u * (bladeFacts.a3 - u * bladeFacts.a4))))

function meanLine(u: number, m: number): readonly [number, number] {
  const p = bladeFacts.camberAt
  if (u < p) return [(m / p ** 2) * (2 * p * u - u * u), ((2 * m) / p ** 2) * (p - u)]
  return [(m / (1 - p) ** 2) * (1 - 2 * p + 2 * p * u - u * u), ((2 * m) / (1 - p) ** 2) * (p - u)]
}

function airfoil(half: number, camber: number, thickness: number): readonly (readonly [number, number])[] {
  const at = Array.from({ length: half + 1 }, (_, i) => (1 - Math.cos((Math.PI * i) / half)) / 2)
  const side = (i: number, sign: number): readonly [number, number] => {
    const u = at[i]!
    const [v, slope] = meanLine(u, camber)
    const t = i === half ? 0 : naca(u, thickness)
    const lean = Math.atan(slope)
    return [u - sign * t * Math.sin(lean) - figureFacts.half, v + sign * t * Math.cos(lean)]
  }
  const upper = at.map((_, i) => side(half - i, 1))
  const lower = at.slice(1).map((_, i) => side(i + 1, -1))
  return [...upper, ...lower]
}

const tenths = (value: number) => String(Math.floor(value * bladeFacts.tenths) / bladeFacts.tenths)

export function blades(shape: Shape, emit: Emit) {
  const total = count(shape, "count", 1, bladeFacts.mostBlades)
  const hub = amount(shape, "hub", 0, figureFacts.reach)
  const tip = amount(shape, "tip", figureFacts.smallest, figureFacts.reach)
  if (tip - hub < figureFacts.smallest)
    refuse(`a blades row needs tip more than its hub: give tip above ${String(hub)}`)
  const chord = amount(shape, "chord", figureFacts.smallest, figureFacts.reach)
  const taper = amount(shape, "taper", bladeFacts.leastTaper, bladeFacts.mostTaper, 1)
  const pitch = amount(shape, "pitch", -bladeFacts.mostPitch, bladeFacts.mostPitch, 0)
  const twist = amount(shape, "twist", -bladeFacts.mostTwist, bladeFacts.mostTwist, 0)
  const camber = amount(shape, "camber", 0, bladeFacts.mostCamber, 0)
  const thickness = amount(
    shape,
    "thickness",
    bladeFacts.leastThickness,
    bladeFacts.mostThickness,
    bladeFacts.usualThickness,
  )
  const sweep = amount(shape, "sweep", -bladeFacts.mostSweep, bladeFacts.mostSweep, 0)
  const shroud = amount(shape, "shroud", 0, figureFacts.reach, 0)
  const arc = amount(shape, "arc", figureFacts.smallest, bladeFacts.fullTurn, bladeFacts.fullTurn)
  const half = Math.ceil(segmentsOf(shape, bladeFacts.segments) / 2)
  const span = tip - hub
  const root = hub - bladeFacts.embed * span
  if (root < figureFacts.smallest)
    refuse(
      `a blades row needs hub above ${tenths((figureFacts.smallest + bladeFacts.embed * tip) / (1 + bladeFacts.embed) + bladeFacts.step)}: give a larger hub or a smaller tip`,
    )
  const tipPitch = Math.abs(pitch) + (pitch < 0 ? -twist : twist)
  if (tipPitch < -bladeFacts.mostTip || tipPitch > bladeFacts.mostTip)
    refuse(
      `a blades row's pitch plus twist reaches ${String(Math.round(tipPitch))} degrees at the tip: keep it within ${String(bladeFacts.mostTip)} by giving less twist`,
    )
  const touching = (radius: number, width: number, angle: number) =>
    (thickness * width) / Math.max(Math.cos(angle * radiansPer), bladeFacts.leastCos) >= (2 * Math.PI * radius) / total
  if (touching(root, chord, Math.abs(pitch)))
    refuse(
      `${String(total)} blades this thick touch at the hub: use fewer blades, less thickness, less pitch or a larger hub`,
    )
  if (touching(tip, chord * taper, tipPitch))
    refuse(`${String(total)} blades this thick touch at the tip: use fewer blades, less thickness or less taper`)
  const rows = Math.min(
    bladeFacts.mostRows,
    Math.max(bladeFacts.fewestRows, 1 + Math.ceil(Math.abs(twist) / bladeFacts.rowTwist)),
  )
  const kept = Array.from({ length: total }, (_, at) => (bladeFacts.fullTurn * at) / total).filter(
    (turn) => turn < arc - figureFacts.slack,
  )
  const perBlade = bladeFacts.quadFaces * half * rows + 2 * (2 * half - 1)
  const triangles = kept.length * perBlade + (shroud > 0 ? bladeFacts.ringFaces * bladeFacts.ringSegments : 0)
  if (triangles > meshFacts.mostFaces)
    refuse(
      `this blades row makes ${String(triangles)} triangles, more than ${String(meshFacts.mostFaces)}: use fewer blades, fewer segments or an arc`,
    )
  const mirror = pitch < 0 ? -1 : 1
  const loop = airfoil(half, camber, thickness)
  const lean = Math.tan(sweep * radiansPer)
  const grid = Array.from({ length: rows + 1 }, (_, k) => {
    const t = k / rows
    const r = root + (tip - root) * t
    const c = chord * (1 + (taper - 1) * t)
    const stagger = (Math.abs(pitch) + mirror * twist * t) * radiansPer
    const cos = Math.cos(stagger)
    const sin = Math.sin(stagger)
    return loop.map(([s, n]): readonly [number, number, number] => {
      const z = c * (s * cos - n * sin) + (r - root) * lean
      const tangent = mirror * c * (s * sin + n * cos)
      return [r, tangent / r, z]
    })
  })
  let zLow = Infinity,
    zHigh = -Infinity
  for (const [, , z] of grid[rows]!) {
    zLow = Math.min(zLow, z)
    zHigh = Math.max(zHigh, z)
  }
  for (const turn of kept) {
    const base = turn * radiansPer
    const place = ([r, angle, z]: readonly [number, number, number]): Point => [
      r * Math.cos(base + angle),
      r * Math.sin(base + angle),
      z,
    ]
    const points = grid.map((row) => row.map(place))
    blade(points, emit)
  }
  if (shroud > 0) {
    const margin = bladeFacts.ringMargin * (zHigh - zLow)
    band(tip - bladeFacts.embed * span, tip + shroud, zLow - margin, zHigh + margin, emit)
  }
}

function blade(points: readonly (readonly Point[])[], emit: Emit) {
  const rows = points.length - 1
  const columns = points[0]!.length - 1
  const raw = points.map((row, k) =>
    row.map((_, j) => {
      const along = sub(row[Math.min(j + 1, columns)]!, row[Math.max(j - 1, 0)]!)
      const up = sub(points[Math.min(k + 1, rows)]![j]!, points[Math.max(k - 1, 0)]![j]!)
      return cross(along, up)
    }),
  )
  const middle = Math.floor(columns / 2)
  const nose = points[0]![middle]!
  const tail = points[0]![0]!
  const sign = dot3(raw[0]![middle]!, sub(nose, tail)) < 0 ? -1 : 1
  const vertex = (k: number, j: number): Vertex => {
    const n = raw[k]![j]!
    return { p: points[k]![j]!, n: unit([n[0] * sign, n[1] * sign, n[2] * sign]) }
  }
  for (let k = 0; k < rows; k++)
    for (let j = 0; j < columns; j++) quad(emit, vertex(k, j), vertex(k, j + 1), vertex(k + 1, j + 1), vertex(k + 1, j))
  for (const [k, outwards] of [
    [0, -1],
    [rows, 1],
  ] as const) {
    const row = points[k]!
    const at = (j: number): Vertex => {
      const p = row[j]!
      return { p, n: unit([outwards * p[0], outwards * p[1], 0]) }
    }
    face(emit, at(middle), at(middle - 1), at(middle + 1))
    for (let i = 1; i < middle - 1; i++)
      quad(emit, at(middle - i), at(middle - i - 1), at(middle + i + 1), at(middle + i))
    face(emit, at(1), at(0), at(columns - 1))
  }
}

function band(inner: number, outer: number, from: number, to: number, emit: Emit) {
  const segments = bladeFacts.ringSegments
  wall(ring(outer, from, segments, false), ring(outer, to, segments, false), emit)
  wall(ring(inner, from, segments, true), ring(inner, to, segments, true), emit)
  for (const [z, nz] of [
    [from, -1],
    [to, 1],
  ] as const) {
    const n: Point = [0, 0, nz]
    const lip = (radius: number) => ring(radius, z, segments, false).map((v): Vertex => ({ p: v.p, n }))
    wall(lip(inner), lip(outer), emit)
  }
}
