import { type Flat, type Point, facing } from "./camera.js"
import { backdropFacts as f } from "./facts.js"
import {
  type Line,
  type Mark,
  type Paint,
  type Side,
  type Thing,
  type Time,
  face,
  fineLine,
  line,
  steps,
} from "./marks.js"
import type { Piece } from "./objects.js"
import defaults from "./defaults.json" with { type: "json" }

type Part = (thing: Thing, suffix: string, lo: Point, hi: Point) => Piece

const minus = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const cross = (a: Point, b: Point): Point => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]
const dot = (a: Point, b: Point) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const middle = (points: readonly Point[]): Point =>
  [0, 1, 2].map((axis) => points.reduce((sum, point) => sum + point[axis]!, 0) / points.length) as unknown as Point
const lean = (normal: Point, light: Flat) => normal[0] * light[0] + normal[1] * light[1]
const hiOf = (thing: Thing): Point => [
  thing.at[0] + thing.size[0],
  thing.at[1] + thing.size[1],
  thing.at[2] + thing.size[2],
]

function frameOf(thing: Thing, front: Side) {
  const [x0, y0, z0] = thing.at
  const [x1, y1] = [x0 + thing.size[0], y0 + thing.size[1]]
  const across = front === "near" || front === "far"
  const run = across ? thing.size[0] : thing.size[1]
  const deep = across ? thing.size[1] : thing.size[0]
  const at = (u: number, v: number, z: number): Point =>
    front === "near"
      ? [x0 + u, y0 + v, z0 + z]
      : front === "far"
        ? [x1 - u, y1 - v, z0 + z]
        : front === "left"
          ? [x0 + v, y1 - u, z0 + z]
          : [x1 - v, y0 + u, z0 + z]
  return { run, deep, at }
}

const outward = (points: readonly Point[], centre: Point): Point => {
  const normal = cross(minus(points[1]!, points[0]!), minus(points[2]!, points[0]!))
  return dot(normal, minus(middle(points), centre)) < 0 ? [-normal[0], -normal[1], -normal[2]] : normal
}

const sideFill = (shaded: boolean, time: Time, lit: Paint = "paper"): Paint =>
  time === "night" ? (shaded ? "shade" : "tone") : shaded ? "mist" : lit

function slopes(thing: Thing, shed: boolean): Piece {
  const front = thing.front ?? (shed || thing.size[0] >= thing.size[1] ? "near" : "left")
  const { run, deep, at } = frameOf(thing, front)
  const rise = thing.size[2]
  const ridge = shed ? deep : deep / 2
  const planes: readonly (readonly Point[])[] = [
    [at(0, 0, 0), at(run, 0, 0), at(run, ridge, rise), at(0, ridge, rise)],
    shed
      ? [at(0, deep, 0), at(run, deep, 0), at(run, deep, rise), at(0, deep, rise)]
      : [at(0, deep, 0), at(run, deep, 0), at(run, ridge, rise), at(0, ridge, rise)],
    [at(0, 0, 0), at(0, ridge, rise), at(0, deep, 0)],
    [at(run, 0, 0), at(run, ridge, rise), at(run, deep, 0)],
  ]
  const every = thing.every ?? f.tileRow
  const centre = middle([at(0, 0, 0), at(run, deep, rise)])
  return {
    name: thing.name,
    stage: "solid",
    lo: thing.at,
    hi: hiOf(thing),
    groups: (view, light, time) => {
      const marks: Mark[] = []
      planes.forEach((points, index) => {
        const normal = outward(points, centre)
        if (!facing(normal, points[0]!, view)) return
        marks.push(face(points, sideFill(lean(normal, light) < -f.slack, time, index < 2 ? "haze" : "paper")))
        if (index > 1 || (shed && index === 1)) return
        const [low, high] = index === 0 ? [0, ridge] : [deep, ridge]
        for (const u of steps(every, run - every / 2, every))
          marks.push({ kind: "line", points: [at(u, low, 0), at(u, high, rise)], fine: true, pair: every })
      })
      return [marks]
    },
  }
}

const fit = defaults.fittings
const profiles: Readonly<Record<"pot" | "lantern" | "lamp", readonly Flat[]>> = defaults.profiles as never

function turned(thing: Thing, shape: keyof typeof profiles): Piece {
  const [x0, y0, z0] = thing.at
  const [w, d, h] = thing.size
  const [cx, cy] = [x0 + w / 2, y0 + d / 2]
  const hangs = shape !== "pot"
  const glow = shape === "lantern"
  const tall = hangs ? Math.min(h / (1 + fit.tassel), w * fit.bodyRatio) : h
  const base = z0 + (glow ? tall * fit.tassel : 0)
  const rings = profiles[shape].map(([r, t]) =>
    Array.from({ length: f.facets }, (_, k): Point => {
      const a = (2 * Math.PI * k) / f.facets
      return [cx + (w / 2) * r * Math.cos(a), cy + (d / 2) * r * Math.sin(a), base + tall * t]
    }),
  )
  const centre: Point = [cx, cy, base + tall / 2]
  const quad = (b: number, k: number): readonly Point[] => {
    const next = (k + 1) % f.facets
    return [rings[b]![k]!, rings[b]![next]!, rings[b + 1]![next]!, rings[b + 1]![k]!]
  }
  return {
    name: thing.name,
    stage: "solid",
    lo: thing.at,
    hi: hiOf(thing),
    groups: (view, light, time) => {
      const bands = rings.length - 1
      const seen = Array.from({ length: bands }, (_, b) =>
        Array.from({ length: f.facets }, (_, k) => {
          const points = quad(b, k)
          const normal = outward(points, centre)
          if (!facing(normal, points[0]!, view)) return undefined
          return glow && time === "night" ? "paper" : sideFill(lean(normal, light) < -f.slack, time)
        }),
      )
      const marks: Mark[] = []
      seen.forEach((band, b) => {
        const start = band.findIndex((paint, k) => paint !== band[(k + f.facets - 1) % f.facets])
        const from = start === -1 ? 0 : start
        let run: number[] = []
        const close = () => {
          const paint = band[run[0]!]
          if (paint !== undefined && run.length > 0) {
            const last = (run.at(-1)! + 1) % f.facets
            const lower = [...run.map((k) => rings[b]![k]!), rings[b]![last]!]
            const upper = [...run.map((k) => rings[b + 1]![k]!), rings[b + 1]![last]!].toReversed()
            marks.push(face([...lower, ...upper], paint, "none"))
          }
          run = []
        }
        for (let i = 0; i < f.facets; i++) {
          const k = (from + i) % f.facets
          if (run.length > 0 && band[k] !== band[run[0]!]) close()
          run.push(k)
        }
        close()
        band.forEach((paint, k) => {
          if (paint === undefined) return
          const [a, b2, c, e] = quad(b, k)
          const left = band[(k + f.facets - 1) % f.facets]
          const right = band[(k + 1) % f.facets]
          if (left === undefined) marks.push(line([a!, e!]))
          else if (glow && k % 2 === 0) marks.push(fineLine([a!, e!]))
          if (right === undefined) marks.push(line([b2!, c!]))
          if (seen[b - 1]?.[k] === undefined) marks.push(line([a!, b2!]))
          if (seen[b + 1]?.[k] === undefined) marks.push(line([e!, c!]))
        })
      })
      const top = rings.at(-1)!
      if (shape === "pot" && facing([0, 0, 1], top[0]!, view))
        marks.push(face(top, time === "night" ? "shade" : "mist"))
      const lines: Line[] = []
      if (hangs) {
        lines.push(
          fineLine([
            [cx, cy, base + tall],
            [cx, cy, z0 + h],
          ]),
        )
        if (glow)
          lines.push(
            fineLine([
              [cx, cy, base],
              [cx, cy, base - tall * fit.tassel],
            ]),
          )
      }
      return [lines, marks]
    },
  }
}

function lanterns(thing: Thing): readonly Piece[] {
  const [x0, y0, z0] = thing.at
  const [w, d, drop] = thing.size
  const length = Math.hypot(w, d)
  const along = (s: number, sag: number): Point => [x0 + (w * s) / length, y0 + (d * s) / length, z0 - sag]
  const sagAt = (s: number) => f.sagShape * f.lanternSag * (s / length) * (1 - s / length)
  const wire = fineLine(
    Array.from({ length: f.wireSteps + 1 }, (_, i) =>
      along((length * i) / f.wireSteps, sagAt((length * i) / f.wireSteps)),
    ),
  )
  const every = thing.every ?? f.lanternEvery
  const hung = steps(every / 2, length, every).map((s, at): Piece => {
    const [cx, cy, top] = along(s, sagAt(s))
    const hang = Math.min(drop, top)
    const across = hang * fit.lanternGirth
    return turned(
      {
        kind: "lantern",
        name: `${thing.name} ${String(at + 1)}`,
        at: [cx - across / 2, cy - across / 2, top - hang],
        size: [across, across, hang],
      },
      "lantern",
    )
  })
  const lo: Point = [Math.min(x0, x0 + w), Math.min(y0, y0 + d), z0 - f.lanternSag]
  const hi: Point = [Math.max(x0, x0 + w), Math.max(y0, y0 + d), z0]
  return [{ name: `${thing.name} wire`, stage: "solid", lo, hi, groups: () => [[wire]] }, ...hung]
}

function beams(thing: Thing): Piece {
  const [x0, y0, z0] = thing.at
  const [w, d, h] = thing.size
  const [xm, z1] = [x0 + w / 2, z0 + h]
  const marks: Mark[] = []
  for (const y of steps(y0, y0 + d, thing.every ?? f.trussEvery)) {
    const p = (x: number, z: number): Point => [x, y, z]
    marks.push(
      line([p(x0, z0), p(x0 + w, z0)]),
      line([p(x0, z0), p(xm, z1), p(x0 + w, z0)]),
      fineLine([p(xm, z0), p(xm, z1)]),
      fineLine([p(x0 + w * fit.quarter, z0), p(x0 + w * fit.quarter, z0 + h / 2)]),
      fineLine([p(x0 + w * (1 - fit.quarter), z0), p(x0 + w * (1 - fit.quarter), z0 + h / 2)]),
      fineLine([p(x0 + w * fit.quarter, z0), p(xm, z1)]),
      fineLine([p(x0 + w * (1 - fit.quarter), z0), p(xm, z1)]),
    )
  }
  for (const [x, z] of [
    [xm, z1],
    [x0 + w * fit.quarter, z0 + h / 2],
    [x0 + w * (1 - fit.quarter), z0 + h / 2],
  ] as const)
    marks.push(
      line([
        [x, y0, z],
        [x, y0 + d, z],
      ]),
    )
  return { name: thing.name, stage: "solid", lo: thing.at, hi: hiOf(thing), groups: () => [marks] }
}

function gate(thing: Thing, part: Part): readonly Piece[] {
  const { run, deep, at } = frameOf(thing, thing.size[0] >= thing.size[1] ? "near" : "left")
  const h = thing.size[2]
  const post = Math.min(fit.postMost, run * fit.postPart)
  const inset = run * fit.postFrom
  const box = (suffix: string, u0: number, u1: number, v0: number, v1: number, z0: number, z1: number) => {
    const [a, b] = [at(u0, v0, z0), at(u1, v1, z1)]
    return part(
      thing,
      suffix,
      [Math.min(a[0], b[0]), Math.min(a[1], b[1]), a[2]],
      [Math.max(a[0], b[0]), Math.max(a[1], b[1]), b[2]],
    )
  }
  const [v0, v1] = [(deep - post) / 2, (deep + post) / 2]
  const beam = h * fit.beamPart
  return [
    box("post 1", inset, inset + post, v0, v1, 0, h - beam),
    box("post 2", run - inset - post, run - inset, v0, v1, 0, h - beam),
    box(
      "tie",
      inset * fit.tieReach,
      run - inset * fit.tieReach,
      v0 + post * fit.quarter,
      v1 - post * fit.quarter,
      h * fit.tieAt,
      h * fit.tieAt + beam * fit.tiePart,
    ),
    box("top", 0, run, 0, deep, h - beam, h),
  ]
}

export function fittingOf(thing: Thing, part: Part): readonly Piece[] | undefined {
  if (thing.kind === "roof" || thing.kind === "awning") return [slopes(thing, thing.kind === "awning")]
  if (thing.kind === "pot" || thing.kind === "lantern" || thing.kind === "lamp") return [turned(thing, thing.kind)]
  if (thing.kind === "lanterns") return lanterns(thing)
  if (thing.kind === "beams") return [beams(thing)]
  if (thing.kind === "gate") return gate(thing, part)
  return undefined
}
