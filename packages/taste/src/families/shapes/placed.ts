import { pathSegments, type Point } from "@airdesign/doom"
import { spellingDistance } from "../../tree/index.js"
import type { Param, ShapeDef, Stroke, Values } from "./shape-def.js"

export type Placed = { readonly kind: string; readonly scale: number; readonly strokes: readonly Stroke[] }
export type Refused = { readonly field: string; readonly note: string }

const placing = new Set(["kind", "at", "size", "turn", "flip"])
const finite = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value)
const object = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

function closest(name: string, names: readonly string[], most = 3): readonly string[] {
  return names
    .map((each) => ({ each, apart: spellingDistance(name, each) - (each.includes(name) ? 2 : 0) }))
    .sort((left, right) => left.apart - right.apart || (left.each < right.each ? -1 : 1))
    .slice(0, most)
    .map(({ each }) => each)
}

const listed = (names: readonly string[]) =>
  names.length <= 1 ? names.join("") : names.slice(0, -1).join(", ") + " or " + names.at(-1)!

const range = (param: Param) =>
  param.kind === "number"
    ? "a number from " + String(param.min) + " to " + String(param.max)
    : param.kind === "choice"
      ? listed(param.values.map((value) => '"' + value + '"'))
      : "true or false"

function valueOf(param: Param, value: unknown) {
  if (param.kind === "number") return finite(value) && value >= param.min && value <= param.max
  if (param.kind === "choice") return typeof value === "string" && param.values.includes(value)
  return typeof value === "boolean"
}

function valuesOf(def: ShapeDef, kind: string, asked: Readonly<Record<string, unknown>>): { values: Values } | Refused {
  const names = Object.keys(def.params)
  const values: Record<string, number | string | boolean> = {}
  for (const [name, value] of Object.entries(asked)) {
    if (placing.has(name)) continue
    const param = def.params[name]
    if (!param)
      return {
        field: name,
        note: names.length
          ? kind + " has no " + name + ". Set " + listed(closest(name, names)) + "."
          : kind + " has no parameters. Give kind, at, size, turn and flip only.",
      }
    if (!valueOf(param, value)) return { field: name, note: name + " takes " + range(param) + "." }
    values[name] = value as number | string | boolean
  }
  for (const name of names) if (!(name in values)) values[name] = def.params[name]!.default
  return { values }
}

const number = (value: number) => String(Math.round(value * 100) / 100)

function moved(d: string, move: (point: Point) => Point): string {
  const p = (point: Point) => {
    const to = move(point)
    return number(to.x) + " " + number(to.y)
  }
  return pathSegments(d, true)
    .map((segment) =>
      segment.kind === "close"
        ? "Z"
        : segment.kind === "cubic"
          ? "C" + p(segment.c1) + " " + p(segment.c2) + " " + p(segment.to)
          : (segment.kind === "move" ? "M" : "L") + p(segment.to),
    )
    .join("")
}

const flips: ReadonlyMap<unknown, boolean> = new Map<unknown, boolean>([
  [-1, true],
  ["horizontal", true],
  [1, false],
  ["none", false],
])

export function placed(registry: Readonly<Record<string, ShapeDef>>, asked: unknown): Placed | Refused {
  const kinds = Object.keys(registry)
  if (!object(asked) || typeof asked.kind !== "string")
    return { field: "kind", note: "Give shape a kind, at: [x,y] and a positive size. Find kinds with shapes({query})." }
  const { kind, at, size, turn = 0, flip = false } = asked
  const def = Object.hasOwn(registry, kind) ? registry[kind] : undefined
  if (!def)
    return {
      field: "kind",
      note:
        kind + " is no shape. The closest are " + listed(closest(kind, kinds)) + ". Find more with shapes({query}).",
    }
  if (!Array.isArray(at) || at.length !== 2 || !at.every(finite))
    return { field: "at", note: "Give at as [x, y], where the shape's anchor lands." }
  if (!finite(size) || size <= 0)
    return { field: "size", note: "Give size as a positive number, the shape's larger side." }
  if (!finite(turn)) return { field: "turn", note: "Give turn in degrees clockwise." }
  const mirror = typeof flip === "boolean" ? flip : flips.get(flip)
  if (mirror === undefined) return { field: "flip", note: "Give flip as true to mirror the shape left to right." }
  const read = valuesOf(def, kind, asked)
  if ("note" in read) return read
  const scale = size / Math.max(def.box[0], def.box[1])
  const radians = ((turn % 360) * Math.PI) / 180
  const cos = Math.cos(radians) * scale,
    sin = Math.sin(radians) * scale
  const [x, y] = at as [number, number]
  const sign = mirror ? -1 : 1
  const move = (point: Point) => {
    const u = point.x * sign
    return { x: x + u * cos - point.y * sin, y: y + u * sin + point.y * cos }
  }
  const strokes = def.draw(read.values).map((stroke) => ({ ...stroke, d: moved(stroke.d, move) }))
  return { kind, scale, strokes }
}
