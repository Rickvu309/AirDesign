import { type Flat, type Point, type View, facing } from "./camera.js"
import { backdropFacts as f } from "./facts.js"
import { fittingOf } from "./fittings.js"
import { artPiece } from "./art.js"
import { flat } from "./ground.js"
import type { Inked } from "./ink.js"
import { outdoorMarks } from "./outdoor.js"
import {
  type Mark,
  type Paint,
  type Side,
  type Thing,
  type Time,
  face,
  fineLine,
  flatRect,
  line,
  sides,
  steps,
} from "./marks.js"

export type Stage = "room" | "solid"
export type Piece = {
  readonly name: string
  readonly stage: Stage
  readonly lo: Point
  readonly hi: Point
  readonly groups: (view: View, light: Flat, time: Time) => readonly (readonly Mark[])[]
  readonly art?: (view: View, light: Flat, time: Time) => readonly Inked[]
}

type Wall = {
  readonly side: Side
  readonly normal: Point
  readonly origin: Point
  readonly along: Point
  readonly run: number
}

const plus = (a: Point, b: Point, scale = 1): Point => [a[0] + b[0] * scale, a[1] + b[1] * scale, a[2] + b[2] * scale]
const up: Point = [0, 0, 1]
const hash = (...values: readonly number[]) =>
  (values.reduce(
    (sum, value, at) => (sum * f.hashMix + Math.round(value * f.hashSeed) * (at + f.hashSalt)) % f.hashPrime,
    f.hashSeed,
  ) %
    f.percent) /
  f.percent

function wallsOf(lo: Point, hi: Point): readonly Wall[] {
  const [w, d] = [hi[0] - lo[0], hi[1] - lo[1]]
  return [
    { side: "near", normal: [0, -1, 0], origin: lo, along: [1, 0, 0], run: w },
    { side: "far", normal: [0, 1, 0], origin: [hi[0], hi[1], lo[2]], along: [-1, 0, 0], run: w },
    { side: "left", normal: [-1, 0, 0], origin: [lo[0], hi[1], lo[2]], along: [0, -1, 0], run: d },
    { side: "right", normal: [1, 0, 0], origin: [hi[0], lo[1], lo[2]], along: [0, 1, 0], run: d },
  ]
}

const rectOn = (wall: Wall, u0: number, u1: number, v0: number, v1: number, lift = 0): readonly Point[] => {
  const base = plus(wall.origin, wall.normal, lift)
  return [
    plus(plus(base, wall.along, u0), up, v0),
    plus(plus(base, wall.along, u1), up, v0),
    plus(plus(base, wall.along, u1), up, v1),
    plus(plus(base, wall.along, u0), up, v1),
  ]
}

const turnedAway = (wall: Wall, light: Flat) => wall.normal[0] * light[0] + wall.normal[1] * light[1] < -f.slack

const shadedSide = (walls: readonly Wall[], light: Flat) => {
  const away = walls
    .map((wall) => ({ wall, dot: wall.normal[0] * light[0] + wall.normal[1] * light[1] }))
    .filter(({ dot }) => dot < -f.slack)
    .toSorted((a, b) => a.dot - b.dot)[0]
  return away?.wall.side
}

function windowsOn(
  wall: Wall,
  height: number,
  grid: Flat,
  across: number,
  door: boolean,
  paint: (i: number, j: number) => Paint,
  doorPaint: Paint,
) {
  const columns = Math.max(1, Math.round((grid[0] * wall.run) / across))
  const rows = grid[1]
  const [cw, ch] = [wall.run / columns, height / rows]
  const bay = Math.floor(columns / 2)
  const marks: Mark[] = []
  for (let i = 0; i < columns; i++)
    for (let j = 0; j < rows; j++) {
      const [u0, u1] = [cw * (i + (1 - f.windowSpan) / 2), cw * (i + (1 + f.windowSpan) / 2)]
      const [v0, v1] = [ch * (j + f.windowSill), ch * (j + f.windowSill + f.windowRise)]
      if (door && j === 0 && i === bay) continue
      marks.push(face(rectOn(wall, u0, u1, v0, v1), paint(i, j), "ring", "quiet"))
    }
  if (door) marks.push(doorOn(wall, ch, doorPaint, cw * bay, cw))
  return marks
}

const doorOn = (wall: Wall, rise: number, paint: Paint, start = 0, room = wall.run) => {
  const span = Math.min(f.doorSpan, room / f.doorRoom, room * f.windowSpan)
  const tall = Math.min(f.doorRise, rise * f.doorPart)
  return face(rectOn(wall, start + (room - span) / 2, start + (room + span) / 2, 0, tall), paint, "ring")
}

function boxPiece(thing: Thing, lo: Point, hi: Point, index: number, details = true): Piece {
  const walls = wallsOf(lo, hi)
  const height = hi[2] - lo[2]
  return {
    name: thing.name,
    stage: "solid",
    lo,
    hi,
    groups: (view, light, time) => {
      const night = time === "night"
      const marks: Mark[] = []
      const top = flatRect(lo[0], lo[1], hi[0], hi[1], hi[2])
      if (facing(up, top[0]!, view)) marks.push(face(top, night ? "tone" : "paper"))
      if (facing([0, 0, -1], lo, view))
        marks.push(face(flatRect(lo[0], lo[1], hi[0], hi[1], lo[2]), night ? "tone" : "mist"))
      const seen = walls.filter((wall) => facing(wall.normal, wall.origin, view))
      const lean = (wall: Wall) => wall.normal[0] * light[0] + wall.normal[1] * light[1]
      const half =
        seen.length > 1 && !seen.some((wall) => turnedAway(wall, light))
          ? seen.reduce((least, wall) => (lean(wall) < lean(least) ? wall : least))
          : undefined
      for (const wall of seen) {
        const shaded = turnedAway(wall, light)
        const lit = wall === half ? "haze" : "paper"
        const paint = shaded ? (night ? "shade" : "mist") : night ? "tone" : lit
        marks.push(face(rectOn(wall, 0, wall.run, 0, height), paint))
        if (!details) continue
        if ((thing.front ?? "near") === wall.side) marks.push(...frontOf(thing, wall, height, paint))
        const glazed = thing.windows !== undefined && (thing.front === undefined || thing.front === wall.side)
        if (glazed) {
          const lit = (i: number, j: number): Paint =>
            night ? (hash(index, i, j, sides.indexOf(wall.side)) < f.lit ? "paper" : "shade") : shaded ? "haze" : "mist"
          const doorPaint = night ? "shade" : "mist"
          marks.push(
            ...windowsOn(wall, height, thing.windows!, hi[0] - lo[0], thing.door === wall.side, lit, doorPaint),
          )
        } else if (thing.door === wall.side) marks.push(doorOn(wall, height, night ? "shade" : "mist"))
        if (thing.kind === "shelf" && (thing.front ?? "near") === wall.side) {
          const [columns, rows] = [
            Math.max(1, Math.round(wall.run / f.shelfColumn)),
            Math.max(2, Math.round(height / f.shelfRow)),
          ]
          const [cw, ch, inset] = [wall.run / columns, height / rows, f.shelfLip]
          for (let i = 0; i < columns; i++)
            for (let j = 0; j < rows; j++)
              marks.push(
                face(
                  rectOn(wall, cw * i + inset, cw * (i + 1) - inset, ch * j + inset, ch * (j + 1) - inset),
                  "shade",
                  "ring",
                ),
              )
        }
      }
      return [marks]
    },
  }
}

function frontOf(thing: Thing, wall: Wall, height: number, paint: Paint): readonly Mark[] {
  const on = (u: number, v: number) => plus(plus(wall.origin, wall.along, u), up, v)
  if (thing.kind === "cabinet") {
    const [columns, rows] = [Math.max(1, Math.round(wall.run / f.doorCell)), height > f.doorTall ? 2 : 1]
    const [cw, ch, inset] = [wall.run / columns, height / rows, f.shelfLip]
    return Array.from({ length: columns * rows }, (_, at) => {
      const [i, j] = [at % columns, Math.floor(at / columns)]
      return face(
        rectOn(wall, cw * i + inset, cw * (i + 1) - inset, ch * j + inset, ch * (j + 1) - inset),
        paint,
        "ring",
        "thin",
      )
    })
  }
  if (thing.kind !== "screen") return []
  const [columns, rows] = thing.grid ?? [
    Math.max(1, Math.round(wall.run / f.lattice)),
    Math.max(1, Math.round(height / f.lattice)),
  ]
  return [
    ...Array.from({ length: columns - 1 }, (_, i) =>
      fineLine([on((wall.run * (i + 1)) / columns, 0), on((wall.run * (i + 1)) / columns, height)]),
    ),
    ...Array.from({ length: rows - 1 }, (_, j) =>
      fineLine([on(0, (height * (j + 1)) / rows), on(wall.run, (height * (j + 1)) / rows)]),
    ),
  ]
}

const part = (thing: Thing, suffix: string, lo: Point, hi: Point, index: number) =>
  boxPiece({ ...thing, name: `${thing.name} ${suffix}` }, lo, hi, index, false)

function furniture(thing: Thing, index: number): readonly Piece[] {
  const [x0, y0, z0] = thing.at
  const [w, d, h] = thing.size
  const [x1, y1, z1] = [x0 + w, y0 + d, z0 + h]
  const leg = f.leg
  const top = thing.kind === "chair" ? z0 + Math.min(f.seat, h) : z1
  const legs = [
    [x0, y0],
    [x1 - leg, y0],
    [x0, y1 - leg],
    [x1 - leg, y1 - leg],
  ].map(([x, y], at) => part(thing, `leg ${String(at + 1)}`, [x!, y!, z0], [x! + leg, y! + leg, top - f.slab], index))
  const slab = part(thing, "top", [x0, y0, top - f.slab], [x1, y1, top], index)
  if (thing.kind !== "chair") return [...legs, slab]
  const back = thing.front ?? "far"
  const [bx0, by0, bx1, by1] =
    back === "near"
      ? [x0, y1 - f.slab, x1, y1]
      : back === "far"
        ? [x0, y0, x1, y0 + f.slab]
        : back === "left"
          ? [x1 - f.slab, y0, x1, y1]
          : [x0, y0, x0 + f.slab, y1]
  return [...legs, slab, part(thing, "back", [bx0, by0, top], [bx1, by1, z1], index)]
}

function bed(thing: Thing, index: number): readonly Piece[] {
  const [x0, y0, z0] = thing.at
  const [w, d, h] = thing.size
  const head = thing.front ?? "far"
  const across = w
  const pillow = Math.min(f.pillowSpan, across * f.pillowSpan)
  const along = head === "far" || head === "near"
  const [px0, py0] = along
    ? [x0 + (w - pillow) / 2, head === "far" ? y0 + d - f.pillowRoom : y0 + f.pillowEdge]
    : [head === "right" ? x0 + w - f.pillowRoom : x0 + f.pillowEdge, y0 + (d - pillow) / 2]
  const [pw, pd] = along ? [pillow, f.pillowDepth] : [f.pillowDepth, pillow]
  return [
    boxPiece(thing, [x0, y0, z0], [x0 + w, y0 + d, z0 + h], index, false),
    part(thing, "pillow", [px0, py0, z0 + h], [px0 + pw, py0 + pd, z0 + h + f.pillowRise], index),
  ]
}

function stairs(thing: Thing): Piece {
  const [x0, y0, z0] = thing.at
  const [w, d, h] = thing.size
  const count = thing.steps ?? Math.max(2, Math.round(h / f.riser))
  const [dy, dz] = [d / count, h / count]
  const [x1, y1, z1] = [x0 + w, y0 + d, z0 + h]
  const profile = (x: number): readonly Point[] => [
    [x, y0, z0],
    ...Array.from({ length: count }, (_, i): readonly Point[] => [
      [x, y0 + i * dy, z0 + (i + 1) * dz],
      [x, y0 + (i + 1) * dy, z0 + (i + 1) * dz],
    ]).flat(),
    [x, y1, z0],
  ]
  return {
    name: thing.name,
    stage: "solid",
    lo: [x0, y0, z0],
    hi: [x1, y1, z1],
    groups: (view) => {
      const marks: Mark[] = []
      const back = facing([0, 1, 0], [x0, y1, z0], view)
      for (let i = count - 1; i >= 0; i--) {
        const [ya, yb, za, zb] = [y0 + i * dy, y0 + (i + 1) * dy, z0 + i * dz, z0 + (i + 1) * dz]
        if (facing([0, -1, 0], [x0, ya, za], view))
          marks.push(
            face(
              [
                [x0, ya, za],
                [x1, ya, za],
                [x1, ya, zb],
                [x0, ya, zb],
              ],
              "tone",
            ),
          )
        if (facing(up, [x0, ya, zb], view)) marks.push(face(flatRect(x0, ya, x1, yb, zb), "paper"))
      }
      if (back)
        marks.push(
          face(
            [
              [x0, y1, z0],
              [x1, y1, z0],
              [x1, y1, z1],
              [x0, y1, z1],
            ],
            "tone",
          ),
        )
      if (facing([-1, 0, 0], [x0, y0, z0], view)) marks.push(face(profile(x0), "paper"))
      if (facing([1, 0, 0], [x1, y0, z0], view)) marks.push(face(profile(x1), "paper"))
      return marks.map((mark) => [mark])
    },
  }
}

function fence(thing: Thing): Piece {
  const [x0, y0, z0] = thing.at
  const [w, d, h] = thing.size
  const alongX = w >= d
  const length = alongX ? w : d
  const at = (s: number, z: number): Point => (alongX ? [x0 + s, y0 + d / 2, z0 + z] : [x0 + w / 2, y0 + s, z0 + z])
  const every = thing.every ?? f.bars
  const marks: Mark[] = [
    ...[h, h - f.rail, f.rail].map((z) => line([at(0, z), at(length, z)])),
    ...steps(0, length, f.postEvery).map((s) => line([at(s, 0), at(s, h)])),
    ...steps(0, length, every).map((s) => fineLine([at(s, f.rail), at(s, h - f.rail)])),
  ]
  return { name: thing.name, stage: "solid", lo: thing.at, hi: [x0 + w, y0 + d, z0 + h], groups: () => [marks] }
}

function pole(thing: Thing, next: Thing | undefined): Piece {
  const [x0, y0, z0] = thing.at
  const [w, d, h] = thing.size
  const [cx, cy] = [x0 + w / 2, y0 + d / 2]
  const tip = z0 + h - f.armDrop
  const toward =
    next === undefined ? undefined : [next.at[0] + next.size[0] / 2 - cx, next.at[1] + next.size[1] / 2 - cy]
  const across =
    toward === undefined ? [1, 0] : [-toward[1]! / Math.hypot(...toward), toward[0]! / Math.hypot(...toward)]
  const arm = (s: number): Point => [cx + across[0]! * s, cy + across[1]! * s, tip]
  const wires: Mark[] = []
  if (next !== undefined) {
    const [nx, ny, nz] = [
      next.at[0] + next.size[0] / 2,
      next.at[1] + next.size[1] / 2,
      next.at[2] + next.size[2] - f.armDrop,
    ]
    for (let k = 0; k < f.wires; k++) {
      const s = (k - (f.wires - 1) / 2) * f.wireApart
      const [ax, ay] = [across[0]! * s, across[1]! * s]
      wires.push(
        fineLine(
          Array.from({ length: f.wireSteps + 1 }, (_, i): Point => {
            const t = i / f.wireSteps
            return [
              cx + ax + (nx - cx) * t,
              cy + ay + (ny - cy) * t,
              tip + (nz - tip) * t - f.sagShape * f.wireSag * t * (1 - t),
            ]
          }),
        ),
      )
    }
  }
  return {
    name: thing.name,
    stage: "solid",
    lo: thing.at,
    hi: [x0 + w, y0 + d, z0 + h],
    groups: (view, light, time) => {
      const [sx, sy] = [cx - view.eye[0], cy - view.eye[1]]
      const reach = Math.hypot(sx, sy) || 1
      const [ox, oy] = [(-sy / reach) * (w / 2), (sx / reach) * (w / 2)]
      const away = ox * light[0] + oy * light[1] < 0 ? 1 : -1
      const strip = (from: number, to: number): readonly Point[] => [
        [cx + ox * away * from, cy + oy * away * from, z0],
        [cx + ox * away * to, cy + oy * away * to, z0],
        [cx + ox * away * to, cy + oy * away * to, z0 + h],
        [cx + ox * away * from, cy + oy * away * from, z0 + h],
      ]
      const body = face(strip(-1, 1), time === "night" ? "tone" : "paper")
      const shade = face(strip(0, 1), time === "night" ? "shade" : "mist", "none")
      return [wires, [body, shade, line([arm(-f.arm / 2), arm(f.arm / 2)])]]
    },
  }
}

function room(thing: Thing): Piece {
  const lo = thing.at
  const hi = plus(lo, thing.size)
  const walls = wallsOf(lo, hi)
  const height = thing.size[2]
  const inward = (wall: Wall): Wall => ({ ...wall, normal: [-wall.normal[0], -wall.normal[1], 0] })
  return {
    name: thing.name,
    stage: "room",
    lo,
    hi,
    groups: (view, light, time) => {
      const night = time === "night"
      const marks: Mark[] = []
      const floor = flatRect(lo[0], lo[1], hi[0], hi[1], lo[2])
      if (facing(up, floor[0]!, view)) marks.push(face(floor, "paper"))
      const ceiling = flatRect(lo[0], lo[1], hi[0], hi[1], hi[2])
      if (facing([0, 0, -1], ceiling[0]!, view)) marks.push(face(ceiling, "tone"))
      const away = shadedSide(walls.map(inward), light)
      for (const wall of walls) {
        if (!facing(inward(wall).normal, wall.origin, view)) continue
        marks.push(face(rectOn(wall, 0, wall.run, 0, height), wall.side === away ? "tone" : "paper"))
        const lift = -f.lift
        const seen = { ...wall, origin: plus(wall.origin, wall.normal, lift) }
        if ((thing.wall ?? "left") === wall.side && thing.windows !== undefined) {
          const [columns, rows] = thing.windows
          const sill = Math.min(f.boardSill, height / f.sillPart)
          const span = (height - sill - f.mullion) / rows
          const cw = wall.run / columns
          for (let i = 0; i < columns; i++)
            for (let j = 0; j < rows; j++) {
              const [u0, u1, v0, v1] = [
                cw * i + f.rail,
                cw * (i + 1) - f.rail,
                sill + span * j,
                sill + span * (j + 1) - f.rail,
              ]
              marks.push(face(rectOn(seen, u0, u1, v0, v1), night ? "shade" : "paper", "ring"))
            }
        }
        if (thing.board === wall.side) {
          const board = wall.run * f.boardSpan
          marks.push(
            face(
              rectOn(seen, (wall.run - board) / 2, (wall.run + board) / 2, f.boardSill, f.boardSill + f.boardRise),
              "shade",
              "ring",
            ),
          )
        }
        if (thing.door === wall.side) marks.push(doorOn(seen, height, "tone"))
      }
      return [marks]
    },
  }
}

export function piecesOf(things: readonly Thing[]): readonly Piece[] {
  return things.flatMap((thing, index): readonly Piece[] => {
    const hi = plus(thing.at, thing.size)
    if (thing.kind === "room") return [room(thing)]
    if (thing.kind === "shape") return [artPiece(thing)]
    if (thing.kind === "water" || thing.kind === "field" || thing.kind === "path")
      return [
        {
          name: thing.name,
          stage: "solid",
          lo: thing.at,
          hi,
          groups: (_view, _light, time) => [outdoorMarks(thing, time)],
        },
      ]
    if (thing.kind === "desk" || thing.kind === "chair" || thing.kind === "stool") return furniture(thing, index)
    const fitting = fittingOf(thing, (whole, suffix, lo, top) => part(whole, suffix, lo, top, index))
    if (fitting !== undefined) return fitting
    if (thing.kind === "bed") return bed(thing, index)
    if (thing.kind === "stairs") return [stairs(thing)]
    if (thing.kind === "fence") return [fence(thing)]
    if (thing.kind === "pole") {
      const next = things.slice(index + 1).find((each) => each.kind === "pole")
      return [pole(thing, next)]
    }
    const casters = things.filter(
      (each) => (each.kind === "building" || each.kind === "box") && Math.abs(each.at[2] - thing.at[2]) < f.touch,
    )
    const groups: Piece["groups"] = (_view, light, time) => [flat(thing, time, casters, light)]
    if (thing.kind === "road" || thing.kind === "tiles" || thing.kind === "tracks" || thing.kind === "lights")
      return [{ name: thing.name, stage: "solid", lo: thing.at, hi, groups }]
    return [boxPiece(thing, thing.at, hi, index)]
  })
}
