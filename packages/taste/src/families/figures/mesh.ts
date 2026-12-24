import { BlockPropertyError } from "../../tree/index.js"
import type { Point } from "./camera.js"
import { figureFacts } from "./facts.js"
import {
  type Emit,
  type Pair,
  type Vertex,
  add,
  creaseCos,
  cross,
  dot3,
  length,
  meshFacts,
  quad,
  refuse,
  scale,
  sub,
  unit,
} from "./mesh-math.js"
import { chamferedBox, edgedExtrude } from "./mesh-edge.js"
import {
  defaultBox,
  defaultCylinder,
  defaultExtrude,
  roundedLathe,
  sceneTriangleRoom,
  triangleRoom,
  useTriangleRoom,
} from "./mesh-default-edge.js"
import { loft } from "./mesh-loft.js"
import { machineKinds } from "./mesh-machine.js"
import { cylinderBands, helix, latheBands, revolve, sphereBands, torusBands } from "./mesh-revolve.js"
import { smoothFields, smoothMesh, wantsSmooth } from "./mesh-subdivide.js"
import { hollowTube, thinnestWall, walledProfile } from "./mesh-hollow.js"
import { extrude, tube, tubeFrames } from "./mesh-sweep.js"
import { angled, unpacked } from "./mesh-data.js"

export type { Vertex } from "./mesh-math.js"

type Shape = Readonly<Record<string, unknown>>

const fields: Readonly<Record<string, readonly string[]>> = {
  box: ["size", "bevel", "chamfer"],
  cylinder: ["radius", "height", "bore", "bevel", "segments", "sweep"],
  sphere: ["radius", "segments", "sweep"],
  torus: ["radius", "tube", "segments", "sweep"],
  lathe: ["profile", "segments", "sweep", "wall", "bevel"],
  helix: ["radius", "tube", "height", "turns", "segments"],
  tube: ["points", "radius", "segments", "smooth", "wall"],
  extrude: ["outline", "height", "holes", "bevel", "chamfer"],
  loft: ["sections", "power", "segments", "smooth"],
  mesh: ["vertices", "faces", "normals", "data", "stored", ...smoothFields],
}

const isShape = (value: unknown): value is Shape => typeof value === "object" && value !== null && !Array.isArray(value)

function measure(shape: Shape, key: string, least: number = figureFacts.smallest): number {
  const value = shape[key]
  if (typeof value !== "number" || !Number.isFinite(value) || value < least || value > figureFacts.reach)
    refuse(`a ${String(shape.kind)} needs ${key} as a number from ${String(least)} to ${String(figureFacts.reach)}`)
  return value
}

const optional = (shape: Shape, key: string) => (shape[key] === undefined ? 0 : measure(shape, key, 0))

function segmentsOf(shape: Shape, fallback: number): number {
  const value = shape.segments
  if (value === undefined) return fallback
  if (
    typeof value !== "number" ||
    !Number.isInteger(value) ||
    value < meshFacts.fewestSegments ||
    value > meshFacts.mostSegments
  )
    refuse(
      `a ${String(shape.kind)} needs segments as a whole number from ${String(meshFacts.fewestSegments)} to ${String(meshFacts.mostSegments)}`,
    )
  return value
}

function coordinate(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value) || Math.abs(value) > figureFacts.reach)
    refuse(`give each coordinate as a number from -${String(figureFacts.reach)} to ${String(figureFacts.reach)}`)
  return value
}

function list(shape: Shape, key: string, fewest: number, most: number, width: number): readonly (readonly number[])[] {
  const value = shape[key]
  if (!Array.isArray(value) || value.length < fewest || value.length > most)
    refuse(`a ${String(shape.kind)} needs ${key} as a list of ${String(fewest)} to ${String(most)} entries`)
  return value.map((entry: unknown) => {
    if (!Array.isArray(entry) || entry.length !== width)
      refuse(`give each entry of a ${String(shape.kind)}'s ${key} as ${String(width)} numbers`)
    return entry.map(coordinate)
  })
}

const pairs = (rows: readonly (readonly number[])[]) => rows.map((row): Pair => [row[0]!, row[1]!])
const points = (rows: readonly (readonly number[])[]) => rows.map((row): Point => [row[0]!, row[1]!, row[2]!])

function box(shape: Shape, emit: Emit) {
  const size = shape.size
  if (
    !Array.isArray(size) ||
    size.length !== figureFacts.triple ||
    !size.every(
      (side: unknown) => typeof side === "number" && side >= figureFacts.smallest && side <= figureFacts.reach,
    )
  )
    refuse(
      `a box needs size as [width, depth, height], each from ${String(figureFacts.smallest)} to ${String(figureFacts.reach)}`,
    )
  const halves = (size as readonly number[]).map((side) => side / 2)
  const explicit = shape.bevel !== undefined || shape.chamfer !== undefined
  const givenBevel = explicit ? optional(shape, "bevel") : 0
  const chamfer = explicit ? optional(shape, "chamfer") : 0
  if (givenBevel > 0 && chamfer > 0) refuse("a box takes bevel or chamfer, not both")
  if (givenBevel > Math.min(...halves)) refuse("a box's bevel can be at most half its smallest side")
  if (chamfer > Math.min(...halves)) refuse("a box's chamfer can be at most half its smallest side")
  if (chamfer > 0) {
    chamferedBox(halves, chamfer, emit)
    return
  }
  const chosen = explicit
    ? { radius: givenBevel, steps: givenBevel > 0 ? meshFacts.bevelSteps / 2 : 0 }
    : defaultBox(size as readonly number[], triangleRoom())
  const bevel = chosen.radius
  const steps = chosen.steps
  const inner = halves.map((half) => half - bevel)
  const slopes = Array.from({ length: steps }, (_, at) =>
    Math.tan(((steps - at) * Math.PI) / meshFacts.quadrants / steps),
  )
  const across = (edge: number): readonly Pair[] => [
    ...slopes.map((t): Pair => [-edge, -t]),
    ...(edge > 0
      ? ([
          [-edge, 0],
          [edge, 0],
        ] as const)
      : ([[0, 0]] as const)),
    ...[...slopes].reverse().map((t): Pair => [edge, t]),
  ]
  for (let axis = 0; axis < figureFacts.triple; axis++) {
    const u = (axis + 1) % figureFacts.triple
    const v = (axis + 2) % figureFacts.triple
    const us = across(inner[u]!)
    const vs = across(inner[v]!)
    for (const sign of [-1, 1]) {
      const at = ([cu, tu]: Pair, [cv, tv]: Pair): Vertex => {
        const centre = [0, 0, 0]
        const toward = [0, 0, 0]
        centre[axis] = sign * inner[axis]!
        toward[axis] = sign
        centre[u] = cu
        toward[u] = tu
        centre[v] = cv
        toward[v] = tv
        const n = unit([toward[0]!, toward[1]!, toward[2]!])
        return { p: add([centre[0]!, centre[1]!, centre[2]!], scale(n, bevel)), n }
      }
      for (let i = 0; i + 1 < us.length; i++)
        for (let j = 0; j + 1 < vs.length; j++)
          quad(emit, at(us[i]!, vs[j]!), at(us[i + 1]!, vs[j]!), at(us[i + 1]!, vs[j + 1]!), at(us[i]!, vs[j + 1]!))
    }
  }
}

const fullTurn = figureFacts.halfTurn * 2

function sweepOf(shape: Shape) {
  const sweep = shape.sweep === undefined ? fullTurn : measure(shape, "sweep", 1)
  if (sweep > fullTurn) refuse("sweep cannot exceed one full turn")
  return sweep
}

function coil(shape: Shape, emit: Emit) {
  const radius = measure(shape, "radius")
  const wire = measure(shape, "tube")
  const height = measure(shape, "height")
  const turns = measure(shape, "turns")
  if (turns > meshFacts.mostTurns) refuse(`a helix takes up to ${String(meshFacts.mostTurns)} turns`)
  if (wire >= radius) refuse("a helix needs its tube thinner than its radius")
  if (turns >= 1 && height < 2 * wire * turns) refuse("space helix turns at least one wire diameter apart")
  helix(radius, wire, height, turns, segmentsOf(shape, meshFacts.roundSegments), emit)
}

function cylinder(shape: Shape, emit: Emit) {
  const radius = measure(shape, "radius")
  const height = measure(shape, "height")
  const bore = optional(shape, "bore")
  const explicit = shape.bevel !== undefined
  const given = explicit ? optional(shape, "bevel") : 0
  if (bore >= radius - figureFacts.smallest) refuse("a cylinder's bore must be narrower than its radius")
  const limit = Math.min(height / 2, bore > 0 ? (radius - bore) / 2 : radius)
  if (given > limit)
    refuse(`a cylinder's bevel can be at most half its height and half its wall, here ${String(limit)}`)
  const segments = segmentsOf(shape, meshFacts.roundSegments)
  const sweep = sweepOf(shape)
  const chosen = explicit
    ? { radius: given, steps: meshFacts.bevelSteps }
    : defaultCylinder({ radius, height, bore, segments, sweep }, triangleRoom())
  revolve(cylinderBands(radius, height, bore, chosen.radius, chosen.steps), segments, emit, sweep)
}

function lathe(shape: Shape, emit: Emit) {
  const open = shape.wall !== undefined
  const profile = pairs(list(shape, "profile", open ? 2 : figureFacts.triple, meshFacts.mostOutline, 2))
  if (profile.some(([, r]) => r < 0)) refuse("a lathe profile gives each point as [z, r] with r at least 0")
  const explicit = shape.bevel !== undefined
  const bevel = explicit ? optional(shape, "bevel") : undefined
  const segments = segmentsOf(shape, meshFacts.roundSegments)
  const sweep = sweepOf(shape)
  const wall = open ? measure(shape, "wall", thinnestWall) : 0
  const rounded = bevel === 0 ? profile : roundedLathe(profile, bevel, open, segments, sweep, triangleRoom())
  const draw = (line: readonly Pair[]) => {
    const loop = open ? walledProfile(line, wall) : line
    revolve(latheBands(loop), segments, emit, sweep)
  }
  if (bevel !== undefined) {
    draw(rounded)
    return
  }
  try {
    draw(rounded)
  } catch (error) {
    if (!(error instanceof BlockPropertyError)) throw error
    draw(profile)
  }
}

function torus(shape: Shape, emit: Emit) {
  const radius = measure(shape, "radius")
  const thickness = measure(shape, "tube")
  if (thickness >= radius) refuse("a torus needs its tube thinner than its radius")
  const segments = segmentsOf(shape, meshFacts.roundSegments)
  revolve(torusBands(radius, thickness, segments), segments, emit, sweepOf(shape))
}

function wired(raw: Shape, emit: Emit) {
  const shape = unpacked(raw)
  const vertices = points(list(shape, "vertices", figureFacts.triple, meshFacts.mostVertices, figureFacts.triple))
  const faces = shape.faces
  if (!Array.isArray(faces) || faces.length < 1 || faces.length > meshFacts.mostFaces)
    refuse(`a mesh needs faces as a list of 1 to ${String(meshFacts.mostFaces)} entries`)
  const corners = faces.map((entry: unknown) => {
    if (
      !Array.isArray(entry) ||
      entry.length < figureFacts.triple ||
      entry.length > figureFacts.triple + 1 ||
      !entry.every((at: unknown) => Number.isInteger(at) && (at as number) >= 0 && (at as number) < vertices.length)
    )
      refuse(`give each mesh face as 3 or 4 vertex numbers from 0 to ${String(vertices.length - 1)}`)
    return entry as readonly number[]
  })
  if (wantsSmooth(shape, corners)) {
    for (const corner of corners) {
      const [a, b, c, d] = corner.map((at) => vertices[at]!)
      const n = d ? cross(sub(c!, a!), sub(d, b!)) : cross(sub(b!, a!), sub(c!, a!))
      if (new Set(corner).size < corner.length || length(n) < figureFacts.smallest ** 2)
        refuse("a mesh face has no area: give each face corners that are not in a line")
    }
    smoothMesh(shape, vertices, corners, emit)
    return
  }
  const facing = corners.map(([a, b, c]) => {
    const n = cross(sub(vertices[b!]!, vertices[a!]!), sub(vertices[c!]!, vertices[a!]!))
    if (length(n) < figureFacts.smallest ** 2)
      refuse("a mesh face has no area: give each face three points that are not in a line")
    return n
  })
  const given =
    shape.normals === undefined
      ? undefined
      : points(list(shape, "normals", vertices.length, vertices.length, figureFacts.triple))
  if (given?.some((n) => length(n) < figureFacts.smallest)) refuse("give each mesh normal a direction, not [0, 0, 0]")
  const normalOf = given
    ? (at: number) => unit(given[at]!)
    : creased(
        vertices.length,
        corners,
        facing,
        raw.data === undefined && raw.stored === undefined ? undefined : angled(vertices, corners, facing),
      )
  corners.forEach((corner, index) => {
    const [a, b, c] = corner.map((at, slot): Vertex => ({ p: vertices[at]!, n: normalOf(at, index, slot) }))
    emit(a!, b!, c!)
  })
}

function creased(
  count: number,
  corners: readonly (readonly number[])[],
  facing: readonly Point[],
  weigh = (index: number, _slot: number) => facing[index]!,
) {
  const groups: { seed: Point; sum: Point }[][] = Array.from({ length: count }, () => [])
  const chosen = corners.map((corner, index) =>
    corner.map((at, slot) => {
      const seed = unit(facing[index]!)
      const group = groups[at]!.find((each) => dot3(each.seed, seed) >= creaseCos)
      if (group) {
        group.sum = add(group.sum, weigh(index, slot))
        return group
      }
      const made = { seed, sum: weigh(index, slot) }
      groups[at]!.push(made)
      return made
    }),
  )
  return (_: number, index: number, slot: number) => unit(chosen[index]![slot]!.sum)
}

function holesOf(shape: Shape): readonly (readonly Pair[])[] {
  if (shape.holes === undefined) return []
  const given = shape.holes
  if (!Array.isArray(given) || given.length < 1 || given.length > meshFacts.mostHoles)
    refuse(`an extrude needs holes as a list of 1 to ${String(meshFacts.mostHoles)} entries`)
  const loops = given.map((raw: unknown): readonly Pair[] => {
    if (!isShape(raw)) refuse("give each hole as an object")
    const keys = Object.keys(raw)
    const hole: Shape = { ...raw, kind: "hole" }
    if (keys.length === 1 && keys[0] === "outline")
      return pairs(list(hole, "outline", figureFacts.triple, meshFacts.mostOutline, 2))
    if (
      !keys.includes("center") ||
      !keys.includes("radius") ||
      keys.some((key) => !["center", "radius", "segments"].includes(key))
    )
      refuse("give each extrude hole as { center: [x, y], radius, segments } or { outline: [[x, y], ...] }")
    const center = hole.center
    if (!Array.isArray(center) || center.length !== 2) refuse("a hole needs center as [x, y]")
    const [x, y] = center.map(coordinate)
    const radius = measure(hole, "radius")
    const count = segmentsOf(hole, meshFacts.roundSegments)
    return Array.from({ length: count }, (_, at): Pair => {
      const turn = (2 * Math.PI * at) / count
      return [x! + radius * Math.cos(turn), y! + radius * Math.sin(turn)]
    })
  })
  const total = loops.reduce((sum, loop) => sum + loop.length, 0)
  if (total > meshFacts.mostHolePoints)
    refuse(
      `an extrude's holes can have at most ${String(meshFacts.mostHolePoints)} points in all, here ${String(total)}: use fewer segments`,
    )
  return loops
}

function edged(shape: Shape, emit: Emit) {
  const outline = pairs(list(shape, "outline", figureFacts.triple, meshFacts.mostOutline, 2))
  const height = measure(shape, "height")
  const holes = holesOf(shape)
  const explicit = shape.bevel !== undefined || shape.chamfer !== undefined
  const bevel = explicit ? optional(shape, "bevel") : 0
  const chamfer = explicit ? optional(shape, "chamfer") : 0
  if (bevel > 0 && chamfer > 0) refuse("an extrude takes bevel or chamfer, not both")
  if (bevel > 0 || chamfer > 0) {
    edgedExtrude(outline, holes, height, bevel || chamfer, bevel > 0, emit)
    return
  }
  if (!explicit) {
    const chosen = defaultExtrude(outline, holes, height, triangleRoom())
    if (chosen.radius > 0 && chosen.steps > 0) {
      try {
        edgedExtrude(outline, holes, height, chosen.radius, true, emit, chosen.steps)
        return
      } catch (error) {
        if (!(error instanceof BlockPropertyError)) throw error
      }
    }
  }
  extrude(outline, holes, height, emit)
}

const makers: Readonly<Record<string, (shape: Shape, emit: Emit) => void>> = {
  box,
  cylinder,
  lathe,
  torus,
  mesh: wired,
  loft: (shape, emit) => loft(shape, segmentsOf(shape, meshFacts.roundSegments), emit),
  helix: coil,
  sphere: (shape, emit) => {
    const segments = segmentsOf(shape, meshFacts.roundSegments)
    revolve(sphereBands(measure(shape, "radius"), segments), segments, emit, sweepOf(shape))
  },
  tube: (shape, emit) => {
    const frames = tubeFrames(
      points(list(shape, "points", 2, meshFacts.mostPath, figureFacts.triple)),
      segmentsOf(shape, meshFacts.tubeSegments),
      shape.smooth === undefined
        ? true
        : typeof shape.smooth === "boolean"
          ? shape.smooth
          : refuse("tube smooth is true or false"),
    )
    const radius = measure(shape, "radius")
    if (shape.wall === undefined) tube(frames, radius, emit)
    else hollowTube(frames, radius, measure(shape, "wall"), emit)
  },
  extrude: (shape, emit) => edged(shape, emit),
}

export function triangulate(
  raw: unknown,
  emit: (a: Vertex, b: Vertex, c: Vertex) => void,
  room: number = sceneTriangleRoom,
): void {
  useTriangleRoom(room)
  if (!isShape(raw)) refuse("give each shape as an object with a kind")
  const kind = raw.kind
  const known = typeof kind === "string" && Object.hasOwn(fields, kind) ? fields[kind] : undefined
  if (!known) refuse(`a shape's kind is one of ${[...Object.keys(fields), ...machineKinds].join(", ")}`)
  const stray = Object.keys(raw).find((key) => key !== "kind" && !known.includes(key))
  if (stray !== undefined) refuse(`a ${String(kind)} takes ${known.join(", ")}, not ${stray}`)
  makers[kind as string]!(raw, emit)
}
