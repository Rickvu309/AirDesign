import { storedMeshesIn, storedMeshOf } from "./stored-mesh.js"
import { bytesOf } from "@airdesign/doom"
import { BlockPropertyError, counts } from "../../tree/index.js"
import { type Point, type Camera, dot } from "./camera.js"
import { studioFrame } from "./studio-frame.js"
import { figureCaps, figureFacts } from "./facts.js"
import { metric } from "./mesh-thread.js"
import { withEdgeMode } from "./mesh-default-edge.js"
import { meshBudget, trianglesOf } from "./studio-geometry.js"
import { number, triple, place, nameOf, readPose, readGroups, type Pin } from "./scene.js"
import { type Lens, lensOf, readFraming, seenAt } from "./studio-lens.js"
import { exact, fail, isRecord } from "./scene-read.js"
import { readHighlight, readPins } from "./teach.js"
import { grainOf, type Grain } from "./studio-grain.js"
import { studioKey } from "./kept-studios.js"
import { finishes, finishTune, markOf, type Mark } from "./studio-finish.js"
import { patternSpec, patternOf, patternFinish, type Pattern } from "./studio-patterns.js"
import { colorOf, readEnvironment } from "./studio-environment.js"
import { furniture, localMesh } from "./studio-furniture.js"
import { copyLimit, faceId } from "./studio-anchors.js"
import { type Placement, placement } from "./studio-pin-point.js"
import { readShadows, type Shadows } from "./studio-shadows.js"
import { partMovers, rotation } from "./studio-pose.js"
import { inkOf, printCaps, printOf, readPrints } from "./studio-print.js"
import { type Measure, readDimensions } from "./studio-measure.js"
import { type Cut, planeOf, readSection } from "./studio-section.js"
import { transformed } from "./studio-place.js"
import { type Room, readRoom } from "./studio-room-read.js"

const model = counts({ minScale: 0.0001, maxScale: 1000, faceStride: 19, initialFaces: 1024, turn: 360 })

const lighting = counts({
  roughness: 0.38,
  maxEmission: 8,
  lateral: 0.5,
  up: 0.8,
  front: 0.65,
  minExposure: 0.1,
  maxExposure: 4,
  mutedRed: 0.34,
  mutedGreen: 0.37,
  mutedBlue: 0.4,
  mutedRoughness: 0.7,
})

const caps = counts({ materials: 64 })
const origin: Point = [0, 0, 0]
const angle = Math.PI / figureFacts.halfTurn
const unit = number(0, 1)
const scaleOf = triple(number(model.minScale, model.maxScale))
const record = (raw: unknown, label: string, fields: string[]) => {
  if (!isRecord(raw)) return fail("parts", label + " is an object")
  exact(raw, "parts", fields, label + " takes " + fields.join(", "))
  return raw
}

export type Surface = {
  color: Point
  metalness: number
  roughness: number
  coat: number
  transmission: number
  emission: number
  ghost?: number
  grain?: Grain
  pattern?: Pattern
  mark?: Mark
}

function grainSpec(raw: unknown, name: string): Grain {
  const grain = record(raw, name + " grain", ["kind", "pitch", "strength"])
  if (grain.kind !== "brushed" && grain.kind !== "turned")
    return fail("studio", name + " grain kind is brushed or turned")
  return {
    kind: grain.kind,
    pitch: number(figureFacts.smallest, figureFacts.reach)(grain.pitch, name + " grain pitch"),
    strength: grain.strength === undefined ? figureFacts.half : unit(grain.strength, name + " grain strength"),
  }
}

function surfaces(raw: unknown) {
  if (!Array.isArray(raw) || !raw.length || raw.length > caps.materials)
    return fail("studio", "give studio 1 to 64 named materials")
  const byName = new Map<string, Surface>()
  for (const item of raw) {
    const mat = record(item, "material", [
      "name",
      "finish",
      "color",
      "metalness",
      "roughness",
      "coat",
      "transmission",
      "emission",
      "grain",
      "pattern",
      "ghost",
    ])
    const name = nameOf(mat.name, "material name")
    if (byName.has(name)) return fail("studio", "two materials named " + name)
    const finish =
      typeof mat.finish === "string" && Object.hasOwn(finishes, mat.finish) ? finishes[mat.finish] : undefined
    if (mat.finish !== undefined && !finish)
      return fail("studio", name + " finish is one of " + Object.keys(finishes).join(", "))
    const ghost = finish?.ghost
    if (mat.ghost !== undefined && ghost === undefined)
      return fail("studio", name + ' ghost is only for finish "ghost"')
    if (ghost !== undefined)
      for (const field of ["metalness", "roughness", "coat", "transmission", "emission", "grain", "pattern"] as const)
        if (mat[field] !== undefined)
          return fail("studio", name + " " + field + " is not for a ghost finish; set ghost from 0 to 1")
    const pattern = mat.pattern === undefined ? undefined : patternSpec(mat.pattern, name)
    const base = finish ?? (pattern && patternFinish(pattern))
    const tune =
      mat.grain === undefined && mat.pattern === undefined && typeof mat.finish === "string"
        ? finishTune(mat.finish)
        : undefined
    byName.set(name, {
      ...(pattern && { pattern }),
      ...(mat.grain === undefined ? {} : { grain: grainSpec(mat.grain, name) }),
      ...(tune && { mark: tune.mark }),
      color: mat.color === undefined && base ? [base.red, base.green, base.blue] : colorOf(mat.color, name),
      metalness: mat.metalness === undefined ? (base?.metalness ?? 0) : unit(mat.metalness, name + " metalness"),
      roughness:
        mat.roughness === undefined
          ? (tune?.roughness ?? base?.roughness ?? lighting.roughness)
          : unit(mat.roughness, name + " roughness"),
      transmission:
        mat.transmission === undefined ? (base?.transmission ?? 0) : unit(mat.transmission, name + " transmission"),
      coat: mat.coat === undefined ? (tune?.coat ?? base?.coat ?? 0) : unit(mat.coat, name + " coat"),
      emission: number(0, lighting.maxEmission)(mat.emission === undefined ? 0 : mat.emission, name + " emission"),
      ...(ghost === undefined ? {} : { ghost: mat.ghost === undefined ? ghost : unit(mat.ghost, name + " ghost") }),
    })
  }
  return byName
}

const fitted = surfaces([
  { name: "Pane", finish: "glass" },
  { name: "Metal", finish: "steel" },
])
const glazing = fitted.get("Pane")!
const metalRoles = new Set(["handles", "hardware", "sink"])

export const stride = model.faceStride
export type Faces = Float64Array
export type Studio = {
  key: string
  missing: readonly { readonly name: string; readonly sha256: string }[]
  camera: Camera
  lens?: Lens
  apart: number
  faces: Faces
  surfaces: Surface[]
  patterns: ReadonlyMap<number, ReturnType<typeof patternOf>>
  grains: ReadonlyMap<number, ReturnType<typeof grainOf>>
  prints: ReadonlyMap<number, ReturnType<typeof printOf>>
  names: string[]
  pins: readonly Pin[]
  measures: readonly Measure[]
  cut?: Cut
  places: readonly Placement[]
  lit: (on: string) => boolean
  light: Point
  environment: ReturnType<typeof readEnvironment>
  exposure: number
  ground: number
  shadows: Shadows
  room?: { readonly light: Room; readonly faces: Faces }
}

function studioOf(raw: Readonly<Record<string, unknown>>): Studio {
  const json = studioKey(raw)
  const bytes = bytesOf(json)
  const missing = storedMeshesIn(raw.parts).filter(({ sha256 }) => storedMeshOf(sha256) === undefined)
  const key = missing.length ? `${json}\u0000${missing.map(({ sha256 }) => sha256).join(" ")}` : json
  if (bytes > meshBudget.bytes)
    return fail(
      "parts",
      `this studio scene takes ${String(bytes)} bytes and holds up to 65,536. Use repeat for matching parts`,
    )
  const { camera, framing } = readFraming(raw.camera),
    pose = readPose(raw.pose),
    { apart } = pose,
    groups = readGroups(raw.groups)
  const studio = record(raw.studio, "studio", [
    "materials",
    "light",
    "environment",
    "exposure",
    "ground",
    "shadows",
    "dimensions",
    "section",
    "room",
  ])
  const room = readRoom(studio.room)
  const materials = surfaces(studio.materials)
  const ground = studio.ground === undefined ? 0 : unit(studio.ground, "studio ground")
  const shadows = readShadows(studio.shadows)
  const light =
    studio.light === undefined
      ? ([-lighting.lateral, -lighting.up, lighting.front] as const)
      : place(studio.light, "studio light")
  if (!Math.hypot(...light)) return fail("studio", "light must point toward the source")
  const environment = readEnvironment(studio.environment, light)
  const exposure = number(lighting.minExposure, lighting.maxExposure)(
    studio.exposure === undefined ? 1 : studio.exposure,
    "studio exposure",
  )
  if (!Array.isArray(raw.parts) || !raw.parts.length || raw.parts.length > figureCaps.parts)
    return fail("parts", `give studio 1 to ${String(figureCaps.parts)} parts`)
  const parts = raw.parts.map((p: unknown) =>
    record(p, "studio part", [
      "name",
      "material",
      "shape",
      "at",
      "rotate",
      "scale",
      "group",
      "repeat",
      "print",
      "seen",
    ]),
  )
  const names = parts.map((p) => nameOf(p.name, "part name"))
  const all = [...names, ...groups.map((g) => g.name)]
  if (new Set(all).size !== all.length) return fail("parts", "give each part and group a distinct name")
  const highlight = readHighlight(raw.highlight, all)
  const pins = readPins(raw.pins, names, true)
  const unseen = new Set<number>()
  for (const [id, p] of parts.entries()) {
    if (p.seen === undefined || p.seen === true) continue
    if (p.seen !== false) return fail("parts", names[id]! + " seen is true or false")
    if (!room)
      return fail(
        "parts",
        names[id]! + " seen:false is for studio.room, where a part the camera leaves out still blocks the light",
      )
    if (pins.some(({ on }) => on === names[id]))
      return fail("pins", names[id]! + " is not seen, so pin a part the camera shows")
    unseen.add(id)
  }
  const spans: (readonly [number, number])[] = []
  const moverOf = partMovers(pose.parts, parts, names, groups, apart)
  const dimensions = readDimensions(studio.dimensions, names)
  const section = readSection(studio.section, all)
  const lit = (on: string) =>
    highlight !== undefined && (on === highlight || parts[names.indexOf(on)]?.group === highlight)
  let buffer = new Float64Array(stride * model.initialFaces),
    used = 0
  const budget = { used: 0 }
  const paints: Surface[] = []
  const patterns = new Map<number, ReturnType<typeof patternOf>>()
  const grains = new Map<number, ReturnType<typeof grainOf>>()
  const prints = new Map<number, ReturnType<typeof printOf>>()
  const inks: Surface[] = []
  let printCount = 0
  const { screen } = studioFrame(camera)
  const placed: Placement[] = []
  for (const [id, p] of parts.entries()) {
    const name = names[id]!
    const material = materials.get(nameOf(p.material, name + " material"))
    if (!material) return fail("parts", name + " needs a material from studio.materials")
    const group = groups.find((g) => g.name === p.group)
    if (p.group !== undefined && !group) return fail("groups", name + " needs a group from groups")
    const offset = group?.apart ?? origin
    const shade = (material: Surface): Surface =>
      highlight === undefined || lit(name)
        ? material
        : {
            color: [lighting.mutedRed, lighting.mutedGreen, lighting.mutedBlue],
            metalness: 0,
            roughness: lighting.mutedRoughness,
            emission: 0,
            coat: 0,
            transmission: material.transmission,
            ...(material.ghost === undefined ? {} : { ghost: material.ghost }),
          }
    paints.push(shade(material))
    const printed = p.print === undefined ? undefined : readPrints(p.print, name, materials)
    const inkAt = (printed ?? []).map(
      (print) =>
        inks.push(inkOf(print, materials, colorOf, paints[id] === material ? undefined : paints[id])) +
        parts.length -
        1,
    )
    printCount += inkAt.length
    if (printCount > printCaps.perScene)
      return fail("parts", `a studio scene holds ${String(printCaps.perScene)} prints`)
    const [x, y, z] = p.at === undefined ? origin : place(p.at, name + " at")
    const [sx, sy, sz] = p.scale === undefined ? ([1, 1, 1] as const) : scaleOf(p.scale, name + " scale")
    const [rx, ry, rz] = p.rotate === undefined ? origin : place(p.rotate, name + " rotate")
    const repeat = p.repeat === undefined ? undefined : record(p.repeat, "repeat", ["count", "turn", "step", "center"])
    const count = repeat ? number(1, copyLimit, true)(repeat.count, "repeat count") : 1
    const turn = repeat?.turn === undefined ? 0 : number(-model.turn, model.turn)(repeat.turn, "repeat turn")
    const [ox, oy] = repeat?.center === undefined ? origin : place(repeat.center, "repeat center")
    const [dx, dy, dz] = repeat?.step === undefined ? origin : place(repeat.step, "repeat step")
    if (count > 1 && !turn && !dx && !dy && !dz)
      return fail("parts", "repeat needs turn or step to separate the copies")
    const moved = moverOf(id)
    const copies = Array.from({ length: count }, (_, i) => {
      const rot = moved.turn(rotation([rx, ry, rz + i * turn])),
        a = i * turn * angle
      const tx = ox + (x - ox) * Math.cos(a) - (y - oy) * Math.sin(a) + i * dx + offset[0] * apart
      const ty = oy + (x - ox) * Math.sin(a) + (y - oy) * Math.cos(a) + i * dy + offset[1] * apart
      const tz = z + i * dz + offset[2] * apart
      const [a0, a1, a2] = screen(rot(1, 0, 0)),
        [b0, b1, b2] = screen(rot(0, 1, 0)),
        [c0, c1, c2] = screen(rot(0, 0, 1))
      const [mx, my, mz] = screen(moved.place([tx, ty, tz]))
      return { a0, a1, a2, b0, b1, b2, c0, c1, c2, mx, my, mz, pixel: faceId(id, i) }
    })
    placed.push(placement(copies[0]!, [sx, sy, sz]))
    const painted = (paint: Surface, slot: number) =>
      copies.map((copy, i) => {
        const { a0, a1, a2, b0, b1, b2, c0, c1, c2, mx, my, mz } = copy
        const pixel = faceId(id, i, slot)
        const { grain, pattern, mark } = paint
        if (grain?.strength || pattern || mark) {
          const center: Point = [mx, my, mz]
          const axes = [
            [a0, a1, a2],
            [b0, b1, b2],
            [c0, c1, c2],
          ] as const
          const size: Point = [sx, sy, sz]
          const key = pixel + 1
          if (grain?.strength) grains.set(key, grainOf(grain, center, axes, size))
          else if (mark) grains.set(key, markOf(mark, center, axes))
          if (pattern && (pattern.strength || pattern.bump)) patterns.set(key, patternOf(pattern, center, axes, size))
        }
        if (printed)
          prints.set(
            pixel + 1,
            printOf(
              printed,
              inkAt,
              [mx, my, mz],
              [
                [a0, a1, a2],
                [b0, b1, b2],
                [c0, c1, c2],
              ],
              [sx, sy, sz],
            ),
          )
        return slot ? { ...copy, pixel } : copy
      })
    try {
      const shape = p.shape
      let phase = 0
      if (
        isRecord(shape) &&
        shape.kind === "fastener" &&
        typeof shape.size === "string" &&
        Object.hasOwn(metric, shape.size)
      ) {
        const axis = rotation([rx, ry, rz])(0, 0, 1)
        const pitch = metric[shape.size]!
        const turns = (rz * angle) / (2 * Math.PI)
        phase = (dot([x, y, z], axis) / (sz * pitch) - turns) % 1
      }
      const layers = new Map<Surface, typeof copies>()
      const start = used
      const pieces = furniture(shape)
      for (const piece of pieces) {
        const pane = piece.role === "glass" && isRecord(shape) && (shape.kind === "window" || shape.kind === "shower")
        const fitting = !piece.finish && piece.role !== undefined && metalRoles.has(piece.role)
        const paint: Surface | undefined = piece.finish
          ? materials.get(piece.finish)
          : pane
            ? glazing
            : fitting
              ? fitted.get("Metal")
              : material
        if (!paint) return fail("parts", "finishes." + (piece.role ?? "") + " needs a material from studio.materials")
        let layer = layers.get(paint)
        if (!layer) {
          const color = paint === material ? paints[id]! : shade(paint)
          const slot = paint === material ? 0 : parts.length + inks.push(color) - 1
          layer = painted(color, slot)
          layers.set(paint, layer)
        }
        const local = localMesh(
          piece,
          trianglesOf(piece.shape, Math.floor((meshBudget.triangles - used / stride) / count), phase, budget),
        )
        const end = used + (local.length / meshBudget.triangle) * count * stride
        if (end > buffer.length) {
          const grown = new Float64Array(Math.min(Math.max(end, buffer.length * 2), meshBudget.triangles * stride))
          grown.set(buffer)
          buffer = grown
        }
        used = transformed(buffer, used, local, layer, sx, sy, sz)
      }
      if (unseen.has(id)) spans.push([start, used])
    } catch (error) {
      if (!(error instanceof BlockPropertyError)) throw error
      return fail(error.field, name + ": " + error.message.replace(/^figure: /, ""))
    }
  }
  const uncut = (name: string) =>
    section?.whole.some((each) => each === name || parts[names.indexOf(name)]?.group === each) === true
  const whole = buffer.subarray(0, used)
  const faces = spans.length ? withoutSpans(whole, spans) : whole
  const lens = lensOf(framing, faces, names)
  return {
    key,
    missing,
    camera,
    ...(lens ? { lens } : {}),
    apart,
    names,
    pins,
    measures: dimensions.flatMap(({ spots, ...rest }) => {
      const points = spots.map(({ on, at }) => seenAt(lens, placed[names.indexOf(on)]!.at(at)))
      return points.every((point) => point !== undefined) ? [{ ...rest, points }] : []
    }),
    ...(section ? { cut: planeOf(section, screen, uncut, names) } : {}),
    places: placed,
    faces,
    surfaces: [...paints, ...inks],
    grains,
    patterns,
    prints,
    lit,
    light: environment.key,
    environment,
    exposure,
    ground,
    shadows,
    ...(room ? { room: { light: room, faces: whole } } : {}),
  }
}

function withoutSpans(all: Faces, spans: readonly (readonly [number, number])[]): Faces {
  const kept = new Float64Array(all.length - spans.reduce((sum, [a, b]) => sum + b - a, 0))
  let from = 0,
    at = 0
  for (const [a, b] of spans) {
    kept.set(all.subarray(from, a), at)
    at += a - from
    from = b
  }
  kept.set(all.subarray(from), at)
  return kept
}

const tightBudget = (error: unknown): boolean =>
  error instanceof BlockPropertyError && /120,000 triangles/.test(error.message)

export function readStudio(raw: Readonly<Record<string, unknown>>): Studio {
  try {
    return withEdgeMode("round", () => studioOf(raw))
  } catch (error) {
    if (!tightBudget(error)) throw error
  }
  try {
    return withEdgeMode("cheap", () => studioOf(raw))
  } catch (error) {
    if (!tightBudget(error)) throw error
  }
  return withEdgeMode("sharp", () => studioOf(raw))
}
