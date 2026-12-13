import { bytesOf } from "@airdesign/doom"
import { BlockPropertyError, counts } from "../../tree/index.js"
import { type Point, type Camera, dot, viewOf, project, depthOf } from "./camera.js"
import { figureCaps, figureFacts } from "./facts.js"
import { metric } from "./mesh-thread.js"
import { meshBudget, trianglesOf } from "./studio-geometry.js"
import { number, triple, place, nameOf, readCamera, readPose, readGroups, type Pin } from "./scene.js"
import { exact, fail, isRecord } from "./scene-read.js"
import { readHighlight, readPins } from "./teach.js"
import { grainOf, type Grain } from "./studio-grain.js"
import { patternSpec, patternOf, patternFinish, type Pattern } from "./studio-patterns.js"
import { colorOf, readEnvironment } from "./studio-environment.js"
import { faceId } from "./studio-anchors.js"
import { readShadows, type Shadows } from "./studio-shadows.js"
import { partMovers, rotation } from "./studio-pose.js"
import { inkOf, printCaps, printOf, readPrints } from "./studio-print.js"
import { type Measure, readDimensions } from "./studio-measure.js"
import { type Cut, planeOf, readSection } from "./studio-section.js"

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

const caps = counts({ copies: 512, materials: 64 })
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
  grain?: Grain
  pattern?: Pattern
}

type Finish = Pick<Surface, "metalness" | "roughness" | "coat"> & {
  transmission?: number
  red: number
  green: number
  blue: number
}
const finishes: Readonly<Record<string, Finish>> = {
  glass: counts({ red: 0.84, green: 0.95, blue: 1, metalness: 0, roughness: 0.08, coat: 0, transmission: 0.9 }),
  steel: counts({ red: 0.51, green: 0.55, blue: 0.61, metalness: 1, roughness: 0.29, coat: 0 }),
  chrome: counts({ red: 0.78, green: 0.8, blue: 0.82, metalness: 1, roughness: 0.09, coat: 0 }),
  aluminum: counts({ red: 0.86, green: 0.89, blue: 0.92, metalness: 1, roughness: 0.38, coat: 0 }),
  copper: counts({ red: 0.95, green: 0.43, blue: 0.21, metalness: 1, roughness: 0.24, coat: 0 }),
  brass: counts({ red: 0.91, green: 0.61, blue: 0.22, metalness: 1, roughness: 0.25, coat: 0 }),
  rubber: counts({ red: 0.012, green: 0.014, blue: 0.018, metalness: 0, roughness: 0.8, coat: 0 }),
  plastic: counts({ red: 0.58, green: 0.6, blue: 0.62, metalness: 0, roughness: 0.42, coat: 0 }),
  enamel: counts({ red: 0.025, green: 0.12, blue: 0.21, metalness: 0, roughness: 0.34, coat: 1 }),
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
    ])
    const name = nameOf(mat.name, "material name")
    if (byName.has(name)) return fail("studio", "two materials named " + name)
    const pattern = mat.pattern === undefined ? undefined : patternSpec(mat.pattern, name)
    const finish =
      typeof mat.finish === "string" && Object.hasOwn(finishes, mat.finish) ? finishes[mat.finish] : undefined
    if (mat.finish !== undefined && !finish)
      return fail("studio", name + " finish is one of " + Object.keys(finishes).join(", "))
    const base = finish ?? (pattern && patternFinish(pattern))
    byName.set(name, {
      ...(pattern && { pattern }),
      ...(mat.grain === undefined ? {} : { grain: grainSpec(mat.grain, name) }),
      color: mat.color === undefined && base ? [base.red, base.green, base.blue] : colorOf(mat.color, name),
      metalness: mat.metalness === undefined ? (base?.metalness ?? 0) : unit(mat.metalness, name + " metalness"),
      roughness:
        mat.roughness === undefined
          ? (base?.roughness ?? lighting.roughness)
          : unit(mat.roughness, name + " roughness"),
      transmission:
        mat.transmission === undefined ? (base?.transmission ?? 0) : unit(mat.transmission, name + " transmission"),
      coat: mat.coat === undefined ? (base?.coat ?? 0) : unit(mat.coat, name + " coat"),
      emission: number(0, lighting.maxEmission)(mat.emission === undefined ? 0 : mat.emission, name + " emission"),
    })
  }
  return byName
}

export const stride = model.faceStride
export type Faces = Float64Array
export type Studio = {
  key: string
  camera: Camera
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
  lit: (on: string) => boolean
  light: Point
  environment: ReturnType<typeof readEnvironment>
  exposure: number
  ground: number
  shadows: Shadows
}

export function readStudio(raw: Readonly<Record<string, unknown>>): Studio {
  const key = JSON.stringify(raw)
  const bytes = bytesOf(key)
  if (bytes > meshBudget.bytes)
    return fail(
      "parts",
      `this studio scene takes ${String(bytes)} bytes and holds up to 65,536. Use repeat for matching parts`,
    )
  const camera = readCamera(raw.camera),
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
  ])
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
    record(p, "studio part", ["name", "material", "shape", "at", "rotate", "scale", "group", "repeat", "print"]),
  )
  const names = parts.map((p) => nameOf(p.name, "part name"))
  const all = [...names, ...groups.map((g) => g.name)]
  if (new Set(all).size !== all.length) return fail("parts", "give each part and group a distinct name")
  const highlight = readHighlight(raw.highlight, all)
  const pins = readPins(raw.pins, names)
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
  const view = viewOf(camera)
  const screen = (v: Point): Point => [...project(v, view), depthOf(v, view)]
  const placed: { at: (v: Point) => Point }[] = []
  for (const [id, p] of parts.entries()) {
    const name = names[id]!
    const material = materials.get(nameOf(p.material, name + " material"))
    if (!material) return fail("parts", name + " needs a material from studio.materials")
    const group = groups.find((g) => g.name === p.group)
    if (p.group !== undefined && !group) return fail("groups", name + " needs a group from groups")
    const offset = group?.apart ?? origin
    paints.push(
      highlight === undefined || lit(name)
        ? material
        : {
            color: [lighting.mutedRed, lighting.mutedGreen, lighting.mutedBlue],
            metalness: 0,
            roughness: lighting.mutedRoughness,
            emission: 0,
            coat: 0,
            transmission: material.transmission,
          },
    )
    const printed = p.print === undefined ? undefined : readPrints(p.print, name, materials)
    const inkAt = (printed ?? []).map(
      (print) =>
        inks.push(inkOf(print, materials, colorOf, paints[id] === material ? undefined : paints[id])) +
        parts.length -
        1,
    )
    if (inks.length > printCaps.perScene)
      return fail("parts", `a studio scene holds ${String(printCaps.perScene)} prints`)
    const [x, y, z] = p.at === undefined ? origin : place(p.at, name + " at")
    const [sx, sy, sz] = p.scale === undefined ? ([1, 1, 1] as const) : scaleOf(p.scale, name + " scale")
    const [rx, ry, rz] = p.rotate === undefined ? origin : place(p.rotate, name + " rotate")
    const repeat = p.repeat === undefined ? undefined : record(p.repeat, "repeat", ["count", "turn", "step", "center"])
    const count = repeat ? number(1, caps.copies, true)(repeat.count, "repeat count") : 1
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
      const { grain, pattern } = paints[id]!
      if (grain?.strength || pattern) {
        const center: Point = [mx, my, mz]
        const axes = [
          [a0, a1, a2],
          [b0, b1, b2],
          [c0, c1, c2],
        ] as const
        const size: Point = [sx, sy, sz]
        const pixel = faceId(id, i) + 1
        if (grain?.strength) grains.set(pixel, grainOf(grain, center, axes, size))
        if (pattern && (pattern.strength || pattern.bump)) patterns.set(pixel, patternOf(pattern, center, axes, size))
      }
      if (printed)
        prints.set(
          faceId(id, i) + 1,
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
      return { a0, a1, a2, b0, b1, b2, c0, c1, c2, mx, my, mz, pixel: faceId(id, i) }
    })
    const { a0, a1, a2, b0, b1, b2, c0, c1, c2, mx, my, mz } = copies[0]!
    placed.push({
      at: ([px, py, pz]) => [
        a0 * px * sx + b0 * py * sy + c0 * pz * sz + mx,
        a1 * px * sx + b1 * py * sy + c1 * pz * sz + my,
        a2 * px * sx + b2 * py * sy + c2 * pz * sz + mz,
      ],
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
      const local = trianglesOf(shape, Math.floor((meshBudget.triangles - used / stride) / count), phase, budget)
      const end = used + (local.length / meshBudget.triangle) * count * stride
      if (end > buffer.length) {
        const grown = new Float64Array(Math.min(Math.max(end, buffer.length * 2), meshBudget.triangles * stride))
        grown.set(buffer)
        buffer = grown
      }
      for (let start = 0; start < local.length; start += meshBudget.triangle) {
        for (let copy = 0; copy < count; copy++) {
          const { a0, a1, a2, b0, b1, b2, c0, c1, c2, mx, my, mz, pixel } = copies[copy]!
          for (let j = start; j < start + meshBudget.triangle; j += meshBudget.vertex) {
            const x = local[j]! * sx,
              y = local[j + 1]! * sy,
              z = local[j + 2]! * sz
            const u = local[j + meshBudget.nx]! / sx,
              v = local[j + meshBudget.ny]! / sy,
              w = local[j + meshBudget.nz]! / sz
            const inv = 1 / (Math.sqrt(u * u + v * v + w * w) || 1)
            buffer[used++] = a0 * x + b0 * y + c0 * z + mx
            buffer[used++] = a1 * x + b1 * y + c1 * z + my
            buffer[used++] = a2 * x + b2 * y + c2 * z + mz
            buffer[used++] = (a0 * u + b0 * v + c0 * w) * inv
            buffer[used++] = (a1 * u + b1 * v + c1 * w) * inv
            buffer[used++] = (a2 * u + b2 * v + c2 * w) * inv
          }
          buffer[used++] = pixel
        }
      }
    } catch (error) {
      if (!(error instanceof BlockPropertyError)) throw error
      return fail(error.field, name + ": " + error.message.replace(/^figure: /, ""))
    }
  }
  const uncut = (name: string) =>
    section?.whole.some((each) => each === name || parts[names.indexOf(name)]?.group === each) === true
  return {
    key,
    camera,
    apart,
    names,
    pins,
    measures: dimensions.map(({ spots, ...rest }) => ({
      ...rest,
      points: spots.map(({ on, at }) => {
        const [x, y] = placed[names.indexOf(on)]!.at(at)
        return [x, y] as const
      }),
    })),
    ...(section ? { cut: planeOf(section, screen, uncut, names) } : {}),
    faces: buffer.subarray(0, used),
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
  }
}
