import { pathSegments } from "@airdesign/doom"
import { shapes } from "../nature/index.js"
import { type Values, placed } from "../shapes/index.js"
import { type Flat, type Point, type View, cameraOf, clipFrame, screenOf } from "./camera.js"
import { backdropFacts as f } from "./facts.js"
import { type Inked, mergedArt } from "./ink.js"
import { type Paint, type Thing, type Time, face } from "./marks.js"
import type { Piece } from "./objects.js"

const placing = new Set(["kind", "name", "at", "size", "shape"])

export function shapeValues(raw: Readonly<Record<string, unknown>>) {
  const kinds = Object.keys(shapes)
  if (typeof raw.shape !== "string" || !Object.hasOwn(shapes, raw.shape))
    return {
      field: "shape",
      note: `give shape as a nature shape such as ${kinds.filter((each) => each.endsWith("tree")).join(", ")}; shapes({ category: "nature" }) lists them all`,
    }
  const values = Object.fromEntries(Object.entries(raw).filter(([key]) => !placing.has(key)))
  const unpainted = { [raw.shape]: { ...shapes[raw.shape]!, draw: () => [] } }
  const tried = placed(unpainted, { ...values, kind: raw.shape, at: [0, 0], size: Math.max(...shapes[raw.shape]!.box) })
  return "note" in tried ? { field: tried.field, note: tried.note } : { shape: raw.shape, values }
}

const fade: readonly (Readonly<Record<string, Paint>> | undefined)[] = [
  undefined,
  { ink: "shade", shade: "tone", tone: "mist" },
  { ink: "tone", shade: "mist", tone: "haze" },
]

const groundShadow = (thing: Thing, light: Flat, time: Time) => {
  const [x0, y0, z0] = thing.at
  const [w, d, h] = thing.size
  if (h < f.castFrom || w > h || time === "night") return []
  const [cx, cy] = [x0 + w / 2 - light[0] * h * f.castReach, y0 + d / 2 - light[1] * h * f.castReach]
  const [rx, ry] = [w / f.castNarrow, d / f.castNarrow]
  const ring = Array.from({ length: f.castPoints }, (_, i): Point => {
    const a = (i / f.castPoints) * Math.PI * 2
    return [cx + rx * Math.cos(a), cy + ry * Math.sin(a), z0]
  })
  return [[{ ...face(ring, "mist", "none"), cast: true as const }]]
}

const figure = (value: number) => String(Math.round(value * f.percent) / f.percent)

function flattened(d: string): readonly (readonly Flat[])[] {
  const rings: Flat[][] = []
  let at: Flat = [0, 0]
  for (const segment of pathSegments(d, true)) {
    if (segment.kind === "close") continue
    if (segment.kind === "move") {
      at = [segment.to.x, segment.to.y]
      rings.push([at])
      continue
    }
    const ring = rings.at(-1)!
    if (segment.kind === "cubic") {
      const from = at
      for (let i = 1; i <= f.curveSteps; i++) {
        const t = i / f.curveSteps
        const u = 1 - t
        const mix = (a: number, b: number, c: number, e: number) =>
          u * u * u * a + f.bezier * u * u * t * b + f.bezier * u * t * t * c + t * t * t * e
        ring.push([
          mix(from[0], segment.c1.x, segment.c2.x, segment.to.x),
          mix(from[1], segment.c1.y, segment.c2.y, segment.to.y),
        ])
      }
    } else ring.push([segment.to.x, segment.to.y])
    at = [segment.to.x, segment.to.y]
  }
  return rings
}

export function clipped(d: string, w: number, h: number): string {
  return d
    .split(/(?=M)/)
    .map((part) => {
      const numbers = part.match(/-?[\d.]{1,12}/g)?.map(Number) ?? []
      const xs = numbers.filter((_, at) => at % 2 === 0),
        ys = numbers.filter((_, at) => at % 2 === 1)
      const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
      if (x1 < 0 || y1 < 0 || x0 > w || y0 > h) return ""
      if (x0 >= 0 && y0 >= 0 && x1 <= w && y1 <= h) return part
      return flattened(part)
        .map((ring) => clipFrame(ring, w, h))
        .filter((ring) => ring.length >= f.triangle)
        .map((ring) => "M" + ring.map(([x, y]) => figure(x) + " " + figure(y)).join("L") + "Z")
        .join("")
    })
    .join("")
}

function copyOf(thing: Thing, base: Point, seed: number, view: View, light: Flat): readonly Inked[] {
  const def = shapes[thing.shape!]!
  const near = cameraOf(base, view)
  const top = cameraOf([base[0], base[1], base[2] + thing.size[2]], view)
  if (near[2] < f.near || top[2] < f.near) return []
  const [sx, sy] = screenOf(near, view)
  const [, ty] = screenOf(top, view)
  const tall = Math.abs(sy - ty)
  if (tall < f.speck) return []
  const scale = tall / def.box[1]
  const wide = def.box[0] * scale
  if (sx + wide / 2 < 0 || sx - wide / 2 > view.w || Math.min(sy, ty) > view.h || Math.max(sy, ty) < 0) return []
  const { flip, ...given } = thing.values ?? {}
  const sign = light[0] * view.right[0] + light[1] * view.right[1] > 0 !== (flip === true) ? -1 : 1
  const [ax, ay] = [sx, sy - tall / 2]
  const moved = (d: string) =>
    d.replace(
      /(-?[\d.]{1,12}) (-?[\d.]{1,12})/g,
      (_, x: string, y: string) => `${figure(ax + sign * Number(x) * scale)} ${figure(ay + Number(y) * scale)}`,
    )
  const strokes = def.draw({
    ...Object.fromEntries(Object.entries(def.params).map(([name, param]) => [name, param.default])),
    density: Math.max(f.leastDetail, Math.min(1, tall / f.fullDetail)),
    ...(given as Values),
    seed,
  })
  const band = near[2] < f.farDepth ? 0 : near[2] < f.farDepth * f.fadeReach ? 1 : 2
  const inked: Inked[] = []
  for (const stroke of strokes) {
    const d = clipped(moved(stroke.d), view.w, view.h)
    if (d === "") continue
    const fill = fade[band]?.[stroke.fill ?? "ink"] ?? stroke.fill ?? "ink"
    const last = inked.at(-1)
    if (stroke.width === undefined && last !== undefined && last.weight === undefined && last.fill === fill)
      inked[inked.length - 1] = { ...last, paths: [...last.paths!, d] }
    else
      inked.push({
        name: `${thing.name} ${stroke.name.toLowerCase()}`,
        fill,
        ...(stroke.width === undefined ? {} : { weight: stroke.width * scale }),
        rings: [],
        paths: [d],
      })
  }
  return inked
}

function artOf(thing: Thing, view: View, light: Flat): readonly Inked[] {
  const def = shapes[thing.shape!]!
  const [x0, y0, z0] = thing.at
  const [w, d, h] = thing.size
  const natural = (h * def.box[0]) / def.box[1]
  const copies = Math.max(1, Math.min(f.copies, Math.round(w / natural)))
  const given = thing.values?.seed
  const seed = typeof given === "number" ? given : Math.round(Math.abs(x0 * f.hashPrime + y0 * f.hashMix)) % f.seed
  return mergedArt(
    Array.from({ length: copies }, (_, k) => ({
      name: thing.name,
      layers: copyOf(
        thing,
        [x0 + ((2 * k + 1) * w) / (2 * copies), y0 + d / 2, z0],
        (seed + k * f.hashPrime) % f.seed,
        view,
        light,
      ),
    })),
  )
}

export function artPiece(thing: Thing): Piece {
  return {
    name: thing.name,
    stage: "solid",
    lo: thing.at,
    hi: [thing.at[0] + thing.size[0], thing.at[1] + thing.size[1], thing.at[2] + thing.size[2]],
    groups: (_view, light, time) => groundShadow(thing, light, time),
    art: (view, light) => artOf(thing, view, light),
  }
}
