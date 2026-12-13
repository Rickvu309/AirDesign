import * as doom from "@airdesign/doom"
import { refused } from "./answer.js"
import { charged } from "./call-budget.js"
import type { OperationContext } from "./operation.js"
import { markLayers } from "./vector-path.js"

type Fields = Record<string, unknown>
type Layer = { box: { x: number; y: number; w: number; h: number }; d: string; paint?: Fields }
type Drawn = { layers: Layer[]; look: Fields; target: unknown }
type Ink = (at: OperationContext, field: string, item: unknown, scale: number) => Promise<Drawn>

const object = (v: unknown): v is Fields => typeof v === "object" && v !== null && !Array.isArray(v)
const operations = ["union", "subtract", "intersect", "exclude"]
const joins = ["round", "miter", "bevel"]
const paints = ["name", "fill", "stroke", "strokeWidth", "dash", "opacity", "fillStroke"]

function invalid(at: OperationContext, field: string, note: string): never {
  return at.refuse(refused("field", { field, note }))
}

function placed({ box, d }: Layer) {
  return doom.segmentsPath(
    doom.pathSegments(d).map((s) => {
      const p = (q: doom.Point) => ({ x: box.x + q.x * box.w, y: box.y + q.y * box.h })
      return s.kind === "close"
        ? s
        : s.kind === "cubic"
          ? { ...s, c1: p(s.c1), c2: p(s.c2), to: p(s.to) }
          : { ...s, to: p(s.to) }
    }),
  )
}

const filled = (paint: Fields) => paint.fill !== undefined && paint.fill !== "none"

async function outline(at: OperationContext, field: string, item: unknown, scale: number, ink: Ink) {
  if (object(item) && Object.keys(item).some((k) => paints.includes(k)))
    return invalid(at, field, "Paint the combined path, not its parts.")
  const { layers } = await shapedLayers(at, field, item, scale, ink)
  const d = layers.map(placed).join("")
  if (d.length > doom.limits.row)
    return at.refuse(refused("limit", { field, note: "Split this path into smaller sections." }))
  return d
}

async function combined(at: OperationContext, field: string, item: Fields, scale: number, ink: Ink): Promise<Drawn> {
  const { op, of, offset, join, simplify, ...look } = item
  const kinds = [op, offset, simplify].filter((v) => v !== undefined).length
  let d: string
  if (op !== undefined) {
    if (
      typeof op !== "string" ||
      !operations.includes(op) ||
      !Array.isArray(of) ||
      !of.length ||
      kinds > 1 ||
      join !== undefined
    )
      return invalid(at, field + ".op", "Give op as union, subtract, intersect or exclude and of as a list of paths.")
    const parts: string[] = []
    for (const [i, part] of of.entries())
      parts.push(await outline(at, field + ".of[" + String(i) + "]", part, scale, ink))
    d = charged(() => doom.combinePaths(op as doom.PathOperation, parts))
  } else if (offset !== undefined) {
    if (
      typeof offset !== "number" ||
      !Number.isFinite(offset) ||
      !object(of) ||
      kinds > 1 ||
      (join !== undefined && !joins.includes(join as string))
    )
      return invalid(
        at,
        field + ".offset",
        "Give offset as a distance, of as one path and join as round, miter or bevel.",
      )
    const part = await outline(at, field + ".of", of, scale, ink)
    d = charged(() => doom.offsetPath(part, offset, { join: (join ?? "round") as "round" }))
  } else {
    if (
      typeof simplify !== "number" ||
      !(simplify > 0) ||
      !Number.isFinite(simplify) ||
      !object(of) ||
      join !== undefined
    )
      return invalid(
        at,
        field + ".simplify",
        "Give simplify as a positive distance the path may move and of as one path.",
      )
    const part = await outline(at, field + ".of", of, scale, ink)
    d = charged(() => doom.simplifyPath(part, simplify))
  }
  const marks = doom.pathIslands(d)
  if (!marks.length)
    return invalid(at, field, "Nothing is left of this path. Check the parts overlap the way you meant.")
  return ink(at, field, { ...look, marks }, scale)
}

export async function shapedLayers(
  at: OperationContext,
  field: string,
  item: unknown,
  scale: number,
  ink: Ink,
): Promise<Drawn> {
  if (!object(item)) return ink(at, field, item, scale)
  const { clip, ...rest } = item
  const drawn =
    rest.op !== undefined || rest.offset !== undefined || rest.simplify !== undefined
      ? await combined(at, field, rest, scale, ink)
      : await ink(at, field, rest, scale)
  if (clip === undefined) return drawn
  const { d, keep = "inside", ...extra } = object(clip) ? clip : {}
  if (
    !object(clip) ||
    Object.keys(extra).length ||
    typeof d !== "string" ||
    !doom.pathSegments(d, true).length ||
    (keep !== "inside" && keep !== "outside") ||
    drawn.target !== undefined
  )
    return invalid(at, field + ".clip", "Give clip a closed d in drawing coordinates and keep as inside or outside.")
  const layers = charged(() =>
    drawn.layers.flatMap((layer) => {
      const paint = { ...drawn.look, ...layer.paint }
      const cut = doom.clipPath(placed(layer), d, { keep, lines: !filled(paint) })
      const islands = doom.pathIslands(cut)
      return markLayers(islands).map((part) => (layer.paint ? { ...part, paint: layer.paint } : part))
    }),
  )
  if (!layers.length)
    return invalid(at, field + ".clip", "Nothing is left after the clip. Check the clip covers this path.")
  return { ...drawn, layers }
}
