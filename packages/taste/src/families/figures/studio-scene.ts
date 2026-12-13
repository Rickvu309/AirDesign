import { bytesOf } from "@airdesign/doom"
import { counts } from "../../tree/index.js"
import { type Point, type Camera, viewOf, project, depthOf } from "./camera.js"
import { figureCaps, figureFacts } from "./facts.js"
import { triangulate, type Vertex } from "./mesh.js"
import { number, triple, place, nameOf, readCamera, readPose, readGroups, type Pin } from "./scene.js"
import { exact, fail, isRecord } from "./scene-read.js"
import { readHighlight, readPins } from "./teach.js"

const model = counts({ minScale: 0.0001, maxScale: 1000, faceStride: 19, initialFaces: 1024, turn: 360 })

const rgb = counts({ radix: 16, max: 255, gamma: 2.2, green: 3, blue: 5 })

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

const caps = counts({ bytes: 65_536, triangles: 120000, copies: 512, materials: 64 })
const origin: Point = [0, 0, 0]
const angle = Math.PI / figureFacts.halfTurn
const unit = number(0, 1)
const scaleOf = triple(number(model.minScale, model.maxScale))
const record = (raw: unknown, label: string, fields: string[]) => {
  if (!isRecord(raw)) return fail("parts", label + " is an object")
  exact(raw, "parts", fields, label + " takes " + fields.join(", "))
  return raw
}

function surfaces(raw: unknown) {
  if (!Array.isArray(raw) || !raw.length || raw.length > caps.materials)
    return fail("studio", "give studio 1 to 64 named materials")
  const byName = new Map<string, Surface>()
  for (const item of raw) {
    const mat = record(item, "material", ["name", "color", "metalness", "roughness", "emission"])
    const name = nameOf(mat.name, "material name")
    if (byName.has(name)) return fail("studio", "two materials named " + name)
    const hex = mat.color
    if (typeof hex !== "string" || !/^#[a-f\d]{6}$/i.test(hex))
      return fail("studio", name + " needs a six-digit hex color")
    const linear = (start: number) => (parseInt(hex.slice(start, start + 2), rgb.radix) / rgb.max) ** rgb.gamma
    byName.set(name, {
      color: [linear(1), linear(rgb.green), linear(rgb.blue)],
      metalness: unit(mat.metalness === undefined ? 0 : mat.metalness, name + " metalness"),
      roughness: unit(mat.roughness === undefined ? lighting.roughness : mat.roughness, name + " roughness"),
      emission: number(0, lighting.maxEmission)(mat.emission === undefined ? 0 : mat.emission, name + " emission"),
    })
  }
  return byName
}

export type Surface = { color: Point; metalness: number; roughness: number; emission: number }
export const stride = model.faceStride
export type Faces = Float64Array
export type Studio = {
  key: string
  camera: Camera
  apart: number
  faces: Faces
  surfaces: Surface[]
  names: string[]
  pins: readonly Pin[]
  lit: (on: string) => boolean
  light: Point
  exposure: number
}

function rotation([rx, ry, rz]: Point) {
  const sx = Math.sin(angle * rx),
    cx = Math.cos(angle * rx),
    sy = Math.sin(angle * ry),
    cy = Math.cos(angle * ry),
    sz = Math.sin(angle * rz),
    cz = Math.cos(angle * rz)
  return (x: number, y: number, z: number): Point => {
    const v = y * cx - z * sx,
      w = y * sx + z * cx,
      u = x * cy + w * sy
    return [u * cz - v * sz, u * sz + v * cz, w * cy - x * sy]
  }
}

export function readStudio(raw: Readonly<Record<string, unknown>>): Studio {
  const key = JSON.stringify(raw)
  if (bytesOf(key) > caps.bytes)
    return fail("parts", "a studio scene holds 65,536 bytes. Use repeat for matching parts")
  const camera = readCamera(raw.camera),
    { apart } = readPose(raw.pose),
    groups = readGroups(raw.groups)
  const studio = record(raw.studio, "studio", ["materials", "light", "exposure"])
  const materials = surfaces(studio.materials)
  const light =
    studio.light === undefined
      ? ([-lighting.lateral, -lighting.up, lighting.front] as const)
      : place(studio.light, "studio light")
  if (!Math.hypot(...light)) return fail("studio", "light must point toward the source")
  const exposure = number(lighting.minExposure, lighting.maxExposure)(
    studio.exposure === undefined ? 1 : studio.exposure,
    "studio exposure",
  )
  if (!Array.isArray(raw.parts) || !raw.parts.length || raw.parts.length > figureCaps.parts)
    return fail("parts", `give studio 1 to ${String(figureCaps.parts)} parts`)
  const parts = raw.parts.map((p: unknown) =>
    record(p, "studio part", ["name", "material", "shape", "at", "rotate", "scale", "group", "repeat"]),
  )
  const names = parts.map((p) => nameOf(p.name, "part name"))
  const all = [...names, ...groups.map((g) => g.name)]
  if (new Set(all).size !== all.length) return fail("parts", "give each part and group a distinct name")
  const highlight = readHighlight(raw.highlight, all)
  const pins = readPins(raw.pins, names)
  const lit = (on: string) =>
    highlight !== undefined && (on === highlight || parts[names.indexOf(on)]?.group === highlight)
  let buffer = new Float64Array(stride * model.initialFaces),
    used = 0
  const paints: Surface[] = []
  const view = viewOf(camera)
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
          },
    )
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
    const copies = Array.from({ length: count }, (_, i) => {
      const rot = rotation([rx, ry, rz + i * turn]),
        a = i * turn * angle
      const tx = ox + (x - ox) * Math.cos(a) - (y - oy) * Math.sin(a) + i * dx + offset[0] * apart
      const ty = oy + (x - ox) * Math.sin(a) + (y - oy) * Math.cos(a) + i * dy + offset[1] * apart
      const tz = z + i * dz + offset[2] * apart
      const screen = (v: Point): Point => [...project(v, view), depthOf(v, view)]
      const [a0, a1, a2] = screen(rot(1, 0, 0)),
        [b0, b1, b2] = screen(rot(0, 1, 0)),
        [c0, c1, c2] = screen(rot(0, 0, 1))
      const [mx, my, mz] = screen([tx, ty, tz])
      return ({ p, n }: Vertex) => {
        const x = p[0] * sx,
          y = p[1] * sy,
          z = p[2] * sz
        const u = n[0] / sx,
          v = n[1] / sy,
          w = n[2] / sz
        const inv = 1 / (Math.sqrt(u * u + v * v + w * w) || 1)
        buffer[used++] = a0 * x + b0 * y + c0 * z + mx
        buffer[used++] = a1 * x + b1 * y + c1 * z + my
        buffer[used++] = a2 * x + b2 * y + c2 * z + mz
        buffer[used++] = (a0 * u + b0 * v + c0 * w) * inv
        buffer[used++] = (a1 * u + b1 * v + c1 * w) * inv
        buffer[used++] = (a2 * u + b2 * v + c2 * w) * inv
      }
    })
    triangulate(p.shape, (a, b, c) => {
      if (used + count * stride > caps.triangles * stride)
        fail("parts", "a studio scene holds 120,000 triangles. Reduce segments or repeat count on " + name)
      if (used + count * stride > buffer.length) {
        const grown = new Float64Array(Math.min(buffer.length * 2, caps.triangles * stride))
        grown.set(buffer)
        buffer = grown
      }
      for (const apply of copies) {
        apply(a)
        apply(b)
        apply(c)
        buffer[used++] = id
      }
    })
  }
  return { key, camera, apart, names, pins, faces: buffer.subarray(0, used), surfaces: paints, lit, light, exposure }
}
