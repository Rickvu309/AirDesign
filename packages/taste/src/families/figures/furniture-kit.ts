import { counts } from "../../tree/index.js"
import design from "./furniture.json" with { type: "json" }
import type { Point } from "./camera.js"
import { amount, choice, count, flag, type Shape } from "./mesh-machine-kit.js"
import { exact, fail, isRecord } from "./scene-read.js"

export type Component = { shape: unknown; at?: Point; rotate?: Point; role?: string; finish?: string }
export type Build = (kit: ReturnType<typeof kitOf>) => void
const detail = counts({ disc: 32, tube: 12, lathe: 40, smooth: 100, minimum: 0.7, maximum: 1.6 })
export const sides = [-1, 1]
export function kitOf(shape: Shape) {
  const parts: Component[] = []
  const fields = ["kind", "finishes"]
  const roles = new Set<string>()
  const finishes = shape.finishes === undefined ? {} : shape.finishes
  if (!isRecord(finishes)) return fail("parts", "give finishes as an object of names from studio.materials")
  const add = (role: string, form: Shape, at: Point = [0, 0, 0], rotate?: Point) => {
    if (role) roles.add(role)
    const finish = finishes[role]
    if (finish !== undefined && (typeof finish !== "string" || !finish.trim()))
      return fail("parts", "give finishes." + role + " a name from studio.materials")
    parts.push({ shape: form, at, role, ...(rotate && { rotate }), ...(finish && { finish }) })
  }
  const box = (role: string, at: Point, size: Point, bevel = 0, rotate?: Point) =>
    add(role, { kind: "box", size, bevel }, at, rotate)
  const disc = (role: string, at: Point, radius: number, height: number, bore = 0, rotate?: Point) =>
    add(role, { kind: "cylinder", radius, height, bore, segments: detail.disc, bevel: 0 }, at, rotate)
  const tube = (role: string, radius: number, points: Point[]) =>
    add(role, { kind: "tube", points, radius, segments: detail.tube })
  const lathe = (role: string, at: Point, profile: number[][]) =>
    add(role, { kind: "lathe", profile, segments: detail.lathe, bevel: 0 }, at)
  const read = (key: string) => {
    fields.push(key)
    return key
  }
  const size = (key: string, value: number, low: number, high: number) => amount(shape, read(key), low, high, value)
  const many = (key: string, value: number, low: number, high: number) => count(shape, read(key), low, high, value)
  const pick = (key: string, values: string[]) => choice(shape, read(key), values, values[0]!)
  const yes = (key: string, value: boolean) => flag(shape, read(key), value)
  const raw = (key: string) => shape[read(key)]
  const allow = (...names: string[]) => names.forEach((name) => roles.add(name))
  const done = () => {
    exact(shape, "parts", fields, String(shape.kind) + " takes " + fields.join(", "))
    exact(finishes, "parts", [...roles], String(shape.kind) + " finishes take " + [...roles].join(", "))
    return parts
  }
  const nominal = design.sizes[shape.kind as keyof typeof design.sizes]
  const dimension = (key: string, index: number, base = nominal[index]!) =>
    size(key, base, Math.ceil(base * detail.minimum), Math.floor(base * detail.maximum))
  const width = (base?: number) => dimension("width", 0, base)
  const depth = () => dimension("depth", 1)
  const height = () => dimension("height", 2)
  return {
    width,
    depth,
    height,
    add,
    box,
    disc,
    tube,
    lathe,
    size,
    many,
    pick,
    yes,
    raw,
    allow,
    done,
    kind: shape.kind,
  }
}

export function cloth(rows: Point[][], subdivide = 1) {
  const vertices = rows.flat(),
    faces: number[][] = [],
    n = rows[0]!.length
  for (let k = n; k < vertices.length; k++) if (k % n) faces.push([k - n - 1, k - n, k, k - 1])
  return { kind: "mesh", vertices, faces, subdivide, smooth: detail.smooth }
}
