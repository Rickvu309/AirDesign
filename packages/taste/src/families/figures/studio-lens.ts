import { counts } from "../../tree/index.js"
import { type Camera, type Point, viewOf } from "./camera.js"
import { figureFacts } from "./facts.js"
import { readCamera } from "./scene.js"
import { exact, fail, isRecord } from "./scene-read.js"
import { partAt } from "./studio-anchors.js"
import type { Bounds } from "./studio-floor.js"
import type { Cut } from "./studio-section.js"
import { type Standing, eyeLens, eyeOptics, readEye } from "./studio-eye.js"

const optics = counts({
  shortest: 12,
  longest: 400,
  halfFrame: 12,
  fewestZoom: 0.1,
  mostZoom: 10,
  widest: 1,
  narrowest: 32,
  frameMm: 200,
  near: 0.01,
  stride: 19,
  vertex: 6,
  id: 18,
  normal: 3,
  corners: 4,
})

const axes = figureFacts.triple

const fields = ["azimuth", "elevation", "lens", "target", "zoom", "focus", "aperture", "eye"]
const shape =
  "camera takes azimuth, elevation and, for studio, lens (mm), target (a part), zoom, focus (a part or a number), aperture (f-number) and eye ([x, y, z] to stand inside)"

type Framing = {
  readonly lens?: number
  readonly target?: string
  readonly zoom: number
  readonly focus?: string | number
  readonly aperture?: number
  readonly eye?: Standing
}

export type Lens = {
  readonly distance: number
  readonly center: Point
  readonly window?: Bounds
  readonly focus?: number
  readonly pupil: number
  readonly standing?: boolean
}

const bounded = (value: unknown, field: string, low: number, high: number, unit: string) =>
  typeof value === "number" && Number.isFinite(value) && value >= low && value <= high
    ? value
    : fail("camera", `camera ${field} is ${unit} from ${String(low)} to ${String(high)}`)

const text = (value: unknown, field: string) =>
  typeof value === "string" ? value : fail("camera", `camera ${field} is the name of a part`)

export function readFraming(raw: unknown): { camera: Camera; framing?: Framing } {
  if (!isRecord(raw)) return { camera: readCamera(raw) }
  exact(raw, "camera", fields, shape)
  if (raw.eye !== undefined) {
    const { camera, eye } = readEye(raw)
    return {
      camera,
      framing: {
        lens:
          raw.lens === undefined
            ? eyeOptics.normal
            : bounded(raw.lens, "lens", optics.shortest, optics.longest, "a focal length in mm"),
        zoom: raw.zoom === undefined ? 1 : bounded(raw.zoom, "zoom", optics.fewestZoom, optics.mostZoom, "a number"),
        eye,
      },
    }
  }
  const { lens, target, zoom, focus, aperture, ...angles } = raw
  const camera = readCamera(raw.azimuth === undefined && raw.elevation === undefined ? undefined : angles)
  if ([lens, target, zoom, focus, aperture].every((value) => value === undefined)) return { camera }
  if (aperture !== undefined && lens === undefined)
    return fail("camera", "camera aperture needs a lens: add lens, such as 50, for a camera with depth of field")
  if (focus !== undefined && aperture === undefined)
    return fail("camera", "camera focus needs an aperture, such as 2.8, to blur what is out of focus")
  return {
    camera,
    framing: {
      ...(lens === undefined
        ? {}
        : { lens: bounded(lens, "lens", optics.shortest, optics.longest, "a focal length in mm") }),
      ...(target === undefined ? {} : { target: text(target, "target") }),
      zoom: zoom === undefined ? 1 : bounded(zoom, "zoom", optics.fewestZoom, optics.mostZoom, "a number"),
      ...(focus === undefined
        ? {}
        : {
            focus:
              typeof focus === "number"
                ? bounded(focus, "focus", -figureFacts.reach, figureFacts.reach, "a part's name or a distance")
                : text(focus, "focus"),
          }),
      ...(aperture === undefined
        ? {}
        : { aperture: bounded(aperture, "aperture", optics.widest, optics.narrowest, "an f-number") }),
    },
  }
}

type Box = { low: Point; high: Point }

function boxesOf(faces: Float64Array, parts: number) {
  const low = new Float64Array(axes * (parts + 1)).fill(Infinity),
    high = new Float64Array(axes * (parts + 1)).fill(-Infinity)
  const whole = axes * parts
  for (let at = 0; at < faces.length; at += optics.stride) {
    const slot = axes * partAt(faces[at + optics.id]! + 1)
    for (let v = at; v < at + optics.id; v += optics.vertex)
      for (let k = 0; k < axes; k++) {
        const value = faces[v + k]!
        if (value < low[slot + k]!) low[slot + k] = value
        if (value > high[slot + k]!) high[slot + k] = value
        if (value < low[whole + k]!) low[whole + k] = value
        if (value > high[whole + k]!) high[whole + k] = value
      }
  }
  const box = (slot: number): Box | undefined =>
    low[axes * slot]! <= high[axes * slot]!
      ? {
          low: [low[axes * slot]!, low[axes * slot + 1]!, low[axes * slot + 2]!],
          high: [high[axes * slot]!, high[axes * slot + 1]!, high[axes * slot + 2]!],
        }
      : undefined
  return { boxes: Array.from({ length: parts }, (_, at) => box(at)), all: box(parts) }
}

const middle = ({ low, high }: Box): Point => [(low[0] + high[0]) / 2, (low[1] + high[1]) / 2, (low[2] + high[2]) / 2]
const radius = ({ low, high }: Box) => Math.hypot(high[0] - low[0], high[1] - low[1], high[2] - low[2]) / 2

export function lensOf(framing: Framing | undefined, faces: Float64Array, names: readonly string[]): Lens | undefined {
  if (framing === undefined) return undefined
  const partOf = (name: string, field: string) => {
    const at = names.indexOf(name)
    return at < 0 ? fail("camera", `camera ${field} names a part; ${name} is not one of the parts`) : at
  }
  const { boxes, all } = boxesOf(faces, names.length)
  const target = framing.target === undefined ? undefined : partOf(framing.target, "target")
  const framed = target === undefined ? all : boxes[target]
  if (framed === undefined || all === undefined)
    return fail("camera", "camera target has no visible extent: give that part a shape with faces, or leave target off")
  if (framing.eye) {
    const reach = Math.max(radius(all), figureFacts.smallest)
    return eyeLens(framing.eye, (reach * optics.halfFrame) / (framing.lens ?? eyeOptics.normal) / framing.zoom, reach)
  }
  const center = middle(framed)
  const reach = Math.max(radius(framed), figureFacts.smallest) / framing.zoom
  const distance =
    framing.lens === undefined ? Infinity : (reach * Math.hypot(optics.halfFrame, framing.lens)) / optics.halfFrame
  const lens = { distance, center, pupil: 0 }
  const window =
    target === undefined && framing.zoom === 1 ? undefined : grow(projectedBounds(faces, lens, target), framing.zoom)
  const focusAt =
    typeof framing.focus === "number"
      ? center[2] + framing.focus
      : framing.focus !== undefined
        ? middle(boxes[partOf(framing.focus, "focus")] ?? framed)[2]
        : center[2]
  const pupil =
    framing.aperture === undefined || framing.lens === undefined
      ? 0
      : (2 * reach * framing.lens) / (framing.aperture * optics.frameMm)
  return { distance, center, pupil, ...(window ? { window } : {}), ...(pupil ? { focus: focusAt } : {}) }
}

function grow(bounds: Bounds, zoom: number): Bounds {
  const cx = (bounds.x0 + bounds.x1) / 2,
    cy = (bounds.y0 + bounds.y1) / 2
  const half = Math.max(bounds.x1 - bounds.x0, bounds.y1 - bounds.y0, figureFacts.smallest) / 2 / zoom
  const wide = (bounds.x1 - bounds.x0) / 2 / zoom,
    tall = (bounds.y1 - bounds.y0) / 2 / zoom
  const across = Math.max(wide, half / 2),
    up = Math.max(tall, half / 2)
  return { x0: cx - across, x1: cx + across, y0: cy - up, y1: cy + up }
}

function projectedBounds(faces: Float64Array, lens: Pick<Lens, "distance" | "center">, part?: number): Bounds {
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity
  const out: number[] = []
  for (let at = 0; at < faces.length; at += optics.stride) {
    if (part !== undefined && partAt(faces[at + optics.id]! + 1) !== part) continue
    for (let v = at; v < at + optics.id; v += optics.vertex) {
      if (!screen(lens, faces[v]!, faces[v + 1]!, faces[v + 2]!, out)) continue
      x0 = Math.min(x0, out[0]!)
      x1 = Math.max(x1, out[0]!)
      y0 = Math.min(y0, out[1]!)
      y1 = Math.max(y1, out[1]!)
    }
  }
  return x0 <= x1
    ? { x0, y0, x1, y1 }
    : fail(
        "camera",
        "camera target is behind the camera: name a part in front of the lens, or use a longer lens or a lower zoom",
      )
}

function screen(
  { distance, center }: Pick<Lens, "distance" | "center">,
  x: number,
  y: number,
  d: number,
  out: number[],
) {
  if (distance === Infinity) {
    out[0] = x
    out[1] = y
    out[2] = d
    return true
  }
  const ahead = distance - (d - center[2])
  if (ahead < distance * optics.near) return false
  const k = distance / ahead
  out[0] = center[0] + (x - center[0]) * k
  out[1] = center[1] + (y - center[1]) * k
  out[2] = k
  return true
}

export function projected(faces: Float64Array, lens: Lens): Float64Array {
  const { distance, center } = lens
  if (distance === Infinity) return faces
  const [cx, cy, cz] = center
  const near = cz + distance * (1 - optics.near)
  const out = new Float64Array(2 * faces.length)
  const corner = new Float64Array(optics.corners * optics.vertex)
  let used = 0
  const put = (from: Float64Array, at: number) => {
    const k = distance / (distance - (from[at + 2]! - cz))
    out[used++] = cx + (from[at]! - cx) * k
    out[used++] = cy + (from[at + 1]! - cy) * k
    out[used++] = k
    out[used++] = from[at + optics.normal]!
    out[used++] = from[at + optics.normal + 1]!
    out[used++] = from[at + optics.normal + 2]!
  }
  for (let at = 0; at < faces.length; at += optics.stride) {
    const id = faces[at + optics.id]!
    const a = faces[at + 2]! <= near,
      b = faces[at + optics.vertex + 2]! <= near,
      c = faces[at + 2 * optics.vertex + 2]! <= near
    if (a && b && c) {
      for (let v = 0; v < axes; v++) put(faces, at + v * optics.vertex)
      out[used++] = id
      continue
    }
    if (!a && !b && !c) continue
    const inside = [a, b, c]
    let count = 0
    for (let k = 0; k < axes; k++) {
      const from = at + k * optics.vertex,
        to = at + ((k + 1) % axes) * optics.vertex
      if (inside[k]) corner.set(faces.subarray(from, from + optics.vertex), optics.vertex * count++)
      if (inside[k] !== inside[(k + 1) % axes]) {
        const t = (near - faces[from + 2]!) / (faces[to + 2]! - faces[from + 2]!)
        for (let n = 0; n < optics.vertex; n++)
          corner[optics.vertex * count + n] = faces[from + n]! + (faces[to + n]! - faces[from + n]!) * t
        count++
      }
    }
    for (let k = 1; k + 1 < count; k++) {
      put(corner, 0)
      put(corner, k * optics.vertex)
      put(corner, (k + 1) * optics.vertex)
      out[used++] = id
    }
  }
  return out.subarray(0, used)
}

export function viewDepths(lens: Lens, depths: readonly Float32Array[]) {
  if (lens.distance === Infinity) return
  const base = lens.center[2] + lens.distance
  for (const depth of depths)
    for (let i = 0; i < depth.length; i++) {
      const k = depth[i]!
      if (k > 0) depth[i] = base - lens.distance / k
    }
}

export const stretchAt = (lens: Lens, depth: number) =>
  lens.distance === Infinity ? 1 : (lens.distance - (depth - lens.center[2])) / lens.distance

export const pointAt = (lens: Lens | undefined, x: number, y: number, depth: number): readonly [number, number] => {
  if (!lens) return [x, y]
  const k = stretchAt(lens, depth)
  return [lens.center[0] + (x - lens.center[0]) * k, lens.center[1] + (y - lens.center[1]) * k]
}

export function seenCut(lens: Lens | undefined, cut: Cut | undefined): Cut | undefined {
  if (cut === undefined || lens === undefined || lens.distance === Infinity) return cut
  const { distance, center } = lens
  const [nx, ny, nd] = cut.normal
  const across = nx * center[0] + ny * center[1]
  return {
    normal: [nx, ny, across + nd * (center[2] + distance) - cut.offset],
    offset: across + nd * distance,
    whole: cut.whole,
    facing: cut.normal,
  }
}

export function seenAt(lens: Lens | undefined, [x, y, depth]: Point): readonly [number, number] | undefined {
  if (lens === undefined || lens.distance === Infinity) return [x, y]
  const ahead = lens.distance - (depth - lens.center[2])
  if (ahead < lens.distance * optics.near) return undefined
  const k = lens.distance / ahead
  return [lens.center[0] + (x - lens.center[0]) * k, lens.center[1] + (y - lens.center[1]) * k]
}

export const eye = (lens: Lens | undefined) =>
  lens === undefined || lens.distance === Infinity
    ? undefined
    : { x: lens.center[0], y: lens.center[1], distance: lens.distance }

export function groundThrough(lens: Lens, camera: Camera, ground: number) {
  const { sinE, cosE } = viewOf(camera)
  const { distance, center } = lens
  const [cx, cy, cz] = center
  return (sx: number, sy: number): readonly [number, number] | undefined => {
    const ahead = ((cz + distance) * sinE - ground - cy * cosE) / (((sy - cy) * cosE) / distance + sinE)
    if (!(ahead > distance * optics.near)) return undefined
    const k = ahead / distance
    const y = cy + (sy - cy) * k
    return [cx + (sx - cx) * k, y * sinE + (cz + distance - ahead) * cosE]
  }
}

export function groundBounds(lens: Lens, camera: Camera, ground: number, plan: Bounds): Bounds | undefined {
  const { sinE, cosE } = viewOf(camera)
  const out: number[] = []
  const seen = [plan.x0, plan.x1].flatMap((a) =>
    [plan.y0, plan.y1].flatMap((b) =>
      screen(lens, a, b * sinE - ground * cosE, b * cosE + ground * sinE, out) ? [[out[0]!, out[1]!] as const] : [],
    ),
  )
  if (seen.length < optics.normal) return undefined
  return {
    x0: Math.min(...seen.map(([x]) => x)),
    x1: Math.max(...seen.map(([x]) => x)),
    y0: Math.min(...seen.map(([, y]) => y)),
    y1: Math.max(...seen.map(([, y]) => y)),
  }
}
