import earcut from "earcut"

import { counts } from "../../tree/index.js"
import type { Point } from "./camera.js"
import { figureFacts } from "./facts.js"
import { extrude, gear, gearFacts, toothLoop } from "./mesh-gear.js"
import { type Shape, amount, choice, circle, count, flat, ring, wall, zip } from "./mesh-machine-kit.js"
import { sprocket, sprocketTakes } from "./mesh-sprocket.js"
import {
  type Emit,
  type Pair,
  type Vertex,
  add,
  creaseCos,
  cross,
  dot3,
  edgeNormals,
  face,
  quad,
  radiansPer,
  refuse,
  scale,
  sub,
  unit,
} from "./mesh-math.js"

const formFacts = counts({
  fewestRingTeeth: 20,
  fewestRackTeeth: 2,
  leastCone: 5,
  mostCone: 85,
  widestFace: 3,
  rimModules: 2,
  backModules: 2,
  tenths: 10,
  quarters: 4,
})

const forms = ["spur", "bevel", "internal", "rack", "sprocket"] as const
type Form = (typeof forms)[number]

const takes: Readonly<Record<Form, readonly string[]>> = {
  spur: ["module", "teeth", "width", "bore", "hub", "pressure", "helix"],
  bevel: ["module", "teeth", "width", "cone", "bore", "pressure"],
  internal: ["module", "teeth", "width", "outside", "pressure"],
  rack: ["module", "teeth", "width", "pressure"],
  sprocket: sprocketTakes,
}

export const gearFields = ["form", ...new Set(Object.values(takes).flat())]

const builders: Readonly<Record<Form, (shape: Shape, emit: Emit) => void>> = {
  spur: gear,
  bevel,
  internal,
  rack,
  sprocket,
}

export function gears(shape: Shape, emit: Emit) {
  const form = choice(shape, "form", forms, "spur")
  const stray = Object.keys(shape).find((key) => key !== "kind" && key !== "form" && !takes[form].includes(key))
  if (stray !== undefined) refuse(`a ${form} gear takes ${takes[form].join(", ")}, not ${stray}`)
  builders[form](shape, emit)
}

const tenths = (value: number) => String(Math.floor(value * formFacts.tenths) / formFacts.tenths)

const pressureOf = (shape: Shape) =>
  amount(shape, "pressure", gearFacts.leastPressure, gearFacts.mostPressure, gearFacts.pressure)

function sized(shape: Shape, fewest: number) {
  const module = amount(shape, "module", figureFacts.smallest, figureFacts.reach)
  const teeth = count(shape, "teeth", fewest, gearFacts.mostTeeth)
  const width = amount(shape, "width", figureFacts.smallest, figureFacts.reach)
  if (module * teeth > figureFacts.reach)
    refuse(`a gear's teeth times its module can be at most ${String(figureFacts.reach)}`)
  return { module, teeth, width, pressure: pressureOf(shape) }
}

const polar = ([r, angle]: readonly [number, number]): Pair => [r * Math.cos(angle), r * Math.sin(angle)]

function internal(shape: Shape, emit: Emit) {
  const { module, teeth, width, pressure } = sized(shape, formFacts.fewestRingTeeth)
  const pitch = (module * teeth) / 2
  const root = pitch + gearFacts.dedendum * module
  const outside = amount(shape, "outside", root + module, figureFacts.reach, root + formFacts.rimModules * module)
  const outline = toothLoop(teeth, module, pressure, true).map(polar)
  const normals = edgeNormals(outline).map(([x, y]): Pair => [-x, -y])
  const { vertex } = extrude(outline, normals, 0, width, teeth, emit)
  const out = outline.map(([x, y]): Pair => {
    const size = Math.hypot(x, y)
    return [x / size, y / size]
  })
  const rim = (at: number, z: number) => vertex([out[at]![0] * outside, out[at]![1] * outside], out[at]!, z)
  const total = outline.length
  const top = width / 2
  for (let at = 0; at < total; at++) {
    const next = (at + 1) % total
    wall([rim(at, -top), rim(next, -top)], [rim(at, top), rim(next, top)], emit)
    for (const z of [-top, top]) {
      const n: Point = [0, 0, Math.sign(z)]
      quad(
        emit,
        { p: vertex(outline[at]!, out[at]!, z).p, n },
        { p: vertex(outline[next]!, out[next]!, z).p, n },
        { p: rim(next, z).p, n },
        { p: rim(at, z).p, n },
      )
    }
  }
}

function rack(shape: Shape, emit: Emit) {
  const { module, teeth, width, pressure } = sized(shape, formFacts.fewestRackTeeth)
  const pitch = Math.PI * module
  const length = teeth * pitch
  if (length > figureFacts.reach)
    refuse(`a rack's teeth times π times its module can be at most ${String(figureFacts.reach)}`)
  const slope = Math.tan(pressure * radiansPer)
  const half = (y: number) => (module * (Math.PI - gearFacts.backlash)) / formFacts.quarters - y * slope
  const foot = -gearFacts.dedendum * module
  const back = foot - formFacts.backModules * module
  const end = length / 2
  const outline: Pair[] = [
    [-end, back],
    [end, back],
    [end, foot],
  ]
  for (let tooth = teeth - 1; tooth >= 0; tooth--) {
    const centre = -end + pitch / 2 + tooth * pitch
    outline.push(
      [centre + half(foot), foot],
      [centre + half(module), module],
      [centre - half(module), module],
      [centre - half(foot), foot],
    )
  }
  outline.push([-end, foot])
  const { vertex } = extrude(outline, edgeNormals(outline), 0, width, teeth, emit)
  const corners = earcut(outline.flat())
  for (const z of [-width / 2, width / 2]) {
    const n: Point = [0, 0, Math.sign(z)]
    const at = (k: number): Vertex => ({ p: vertex(outline[corners[k]!]!, [1, 0], z).p, n })
    for (let k = 0; k + 2 < corners.length; k += figureFacts.triple) face(emit, at(k), at(k + 1), at(k + 2))
  }
}

function bevel(shape: Shape, emit: Emit) {
  const { module, teeth, width, pressure } = sized(shape, gearFacts.fewestTeeth)
  const lean = amount(shape, "cone", formFacts.leastCone, formFacts.mostCone) * radiansPer
  const pitch = (module * teeth) / 2
  const reach = pitch / Math.sin(lean)
  if (width > reach / formFacts.widestFace)
    refuse(`a bevel gear's width can be at most ${tenths(reach / formFacts.widestFace)}, a third of its cone distance`)
  const shrink = (reach - width) / reach
  const backRoot = pitch - gearFacts.dedendum * module * Math.cos(lean)
  const innerRoot = backRoot * shrink
  const bore = amount(shape, "bore", 0, innerRoot, 0)
  if (bore > innerRoot - module)
    refuse(
      `a bevel gear's bore can be at most ${tenths(Math.max(0, innerRoot - module))}, one module inside its small end's root`,
    )
  const backApex = -reach * Math.cos(lean) - pitch * Math.tan(lean)
  const loop = toothLoop(teeth / Math.cos(lean), module, pressure, false, teeth)
  const footAt = Math.min(...loop.map(([r]) => r))
  const outer = loop.map(([r, angle]): Point => {
    const turn = angle / Math.cos(lean)
    const across = r * Math.cos(lean)
    return [across * Math.cos(turn), across * Math.sin(turn), backApex + r * Math.sin(lean)]
  })
  const inner = outer.map((p) => scale(p, shrink))
  const total = outer.length
  const normals = outer.map((p, at) => unit(cross(p, sub(outer[(at + 1) % total]!, p))))
  const blend = (a: Point, b: Point) => (dot3(a, b) < creaseCos ? b : unit(add(a, b)))
  for (let at = 0; at < total; at++) {
    const next = (at + 1) % total
    const own = normals[at]!
    const after = normals[next]!
    const start = blend(normals[(at + total - 1) % total]!, own)
    const end = dot3(own, after) < creaseCos ? own : blend(own, after)
    quad(
      emit,
      { p: outer[at]!, n: start },
      { p: outer[next]!, n: end },
      { p: inner[next]!, n: end },
      { p: inner[at]!, n: start },
    )
  }
  const foot = loop.map(([r]) => r === footAt)
  const backZ = outer[foot.indexOf(true)]![2]
  const frontZ = inner[foot.indexOf(true)]![2]
  capTeeth(outer, foot, false, emit)
  capTeeth(inner, foot, true, emit)
  const centre = (z: number): readonly Point[] => (bore > 0 ? circle(bore, z, gearFacts.boreSegments) : [[0, 0, z]])
  zip(
    outer.filter((_, at) => foot[at]),
    centre(backZ),
    false,
    emit,
  )
  zip(
    inner.filter((_, at) => foot[at]),
    centre(frontZ),
    true,
    emit,
  )
  if (bore > 0)
    wall(ring(bore, backZ, gearFacts.boreSegments, true), ring(bore, frontZ, gearFacts.boreSegments, true), emit)
}

function capTeeth(points: readonly Point[], foot: readonly boolean[], up: boolean, emit: Emit) {
  const total = points.length
  const first = foot.indexOf(true)
  const n: Point = [0, 0, up ? 1 : -1]
  let run: Point[] = []
  for (let step = 1; step <= total; step++) {
    const at = (first + step) % total
    run.push(points[at]!)
    if (foot[at] && run.length > 1) {
      const polygon = [points[(at + total - run.length) % total]!, ...run]
      const corners = earcut(polygon.flatMap(([x, y]) => [x, y]))
      for (let k = 0; k + 2 < corners.length; k += figureFacts.triple)
        flat(
          emit,
          { p: polygon[corners[k]!]!, n },
          { p: polygon[corners[k + 1]!]!, n },
          { p: polygon[corners[k + 2]!]!, n },
        )
    }
    if (foot[at]) run = []
  }
}
