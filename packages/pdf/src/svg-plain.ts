import * as doom from "@airdesign/doom"
import type { SvgArt, SvgNode } from "./svg-art.js"
import {
  coordinateMost,
  hold,
  isAscii,
  linked,
  listOf,
  matrixOf,
  NotPlain,
  oneOf,
  part,
  placed,
  isPlainText,
  ramps,
  readAll,
  rooted,
  shapes,
  stop,
  unseen,
} from "./svg-grammar.js"
import { parseSvg } from "./svg-xml.js"

type Room = { readonly width: number; readonly height: number }
type Attributes = Readonly<Record<string, unknown>>

const most = {
  bytes: 200_000,
  shapes: 1_500,
  segments: 20_000,
  layered: 60,
  dashes: 5_000,
  depth: 24,
}
const rounding = 0.0005
const shiftMost = 1 / 2_000
const slipMost = 1 / 50
const turnMost = 1 / 20
const noise = 1e-6
const rampSlipMost = 1 / 100
const gradientLeast = 0.05
const stopGap = 0.1
const dotLeast = 0.005
const unevenMost = 1.01
const thinLeast = 0.1
const farMost = 3
const broad = 8
const sideLeast = 8
const bendLeast = 2

const written = (value: number) => Math.round(value * 1_000) / 1_000
const slip = (value: number) => Math.abs(value - written(value))
const roundedOf = (matrix: doom.Matrix) => matrix.map(written) as unknown as doom.Matrix

const stretch = ([a, b, c, d]: doom.Matrix) => {
  const [sum, area] = [a * a + b * b + c * c + d * d, a * d - b * c]
  const spread = Math.sqrt(Math.max(0, sum * sum - 4 * area * area))
  return { least: Math.sqrt(Math.max(0, (sum - spread) / 2)), most: Math.sqrt((sum + spread) / 2) }
}

type Place = {
  readonly matrix: doom.Matrix
  readonly rounded: doom.Matrix
  readonly depth: number
}
type Look = Readonly<Record<string, string>>

const size = (attributes: Attributes, name: string) => Number.parseFloat(String(attributes[name] ?? "0"))

function pointsOf([tag, attributes]: SvgNode): readonly (doom.Point | null)[] {
  const at = (x: string, y: string) => ({ x: size(attributes, x), y: size(attributes, y) })
  if (tag === "path") {
    let start: doom.Point = { x: 0, y: 0 }
    return doom.pathSegments(String(attributes["d"]), true).flatMap((segment) => {
      if (segment.kind === "close") return [start]
      if (segment.kind === "move") {
        start = segment.to
        return [null, start]
      }
      return segment.kind === "cubic" ? [segment.c1, segment.c2, segment.to] : [segment.to]
    })
  }
  if (tag === "line") return [at("x1", "y1"), at("x2", "y2")]
  if (tag === "polyline" || tag === "polygon") {
    const parts = listOf(String(attributes["points"])).map(Number)
    const corners = parts.flatMap((x, index) => (index % 2 === 0 ? [{ x, y: parts[index + 1]! }] : []))
    return tag === "polygon" ? [...corners, corners[0]!] : corners
  }
  const from = tag === "rect" ? at("x", "y") : at("cx", "cy")
  const wide = tag === "rect" ? at("width", "height") : tag === "circle" ? at("r", "r") : at("rx", "ry")
  const [x, y] = tag === "rect" ? [from.x, from.y] : [from.x - wide.x, from.y - wide.y]
  const [right, bottom] = [from.x + wide.x, from.y + wide.y]
  return [
    { x, y },
    { x: right, y },
    { x: right, y: bottom },
    { x, y: bottom },
    { x, y },
  ]
}

function measured(points: readonly (doom.Point | null)[], { matrix, rounded }: Pick<Place, "matrix" | "rounded">) {
  let [reach, far, length, shift] = [0, 0, 0, 0]
  let last: doom.Point | null = null
  for (const point of points) {
    if (point !== null) {
      const [at, painted] = [doom.applyMatrix(matrix, point), doom.applyMatrix(rounded, point)]
      reach = Math.max(reach, Math.abs(point.x), Math.abs(point.y))
      far = Math.max(far, Math.abs(at.x), Math.abs(at.y))
      shift = Math.max(shift, Math.hypot(at.x - painted.x, at.y - painted.y))
    }
    if (point !== null && last !== null) length += Math.hypot(point.x - last.x, point.y - last.y)
    last = point
  }
  return { reach, far, length, shift }
}

function dotted(points: readonly (doom.Point | null)[], least: number): boolean {
  let start: doom.Point | undefined
  let moved = true
  for (const point of points) {
    if (point === null) {
      if (!moved) return true
      start = undefined
    } else if (start === undefined) {
      start = point
      moved = false
    } else if (Math.hypot(point.x - start.x, point.y - start.y) >= least) moved = true
  }
  return !moved
}

function turned(points: readonly (doom.Point | null)[]): boolean {
  return points.some((to, at) => {
    const from = points[at - 1]
    if (!to || !from) return false
    const [x, y] = [to.x - from.x, to.y - from.y]
    const bend = Math.hypot(written(to.x) - written(from.x) - x, written(to.y) - written(from.y) - y)
    return bend > Math.max(Math.hypot(x, y) * turnMost, noise)
  })
}

const undashed = ([tag, attributes]: SvgNode) =>
  tag === "rect" ||
  tag === "polygon" ||
  (tag === "path" &&
    doom.pathSegments(String(attributes["d"]), true).some(({ kind }) => kind === "cubic" || kind === "close"))

const knotted = ([tag, attributes]: SvgNode) =>
  tag === "path" || ((tag === "polygon" || tag === "polyline") && listOf(String(attributes["points"])).length > 6)

const thin = ([tag, attributes]: SvgNode, weight: number) => {
  if (tag === "rect") {
    const round = size(attributes, "rx") > 0 || size(attributes, "ry") > 0
    return round && Math.min(size(attributes, "width"), size(attributes, "height")) < weight
  }
  if (tag !== "circle" && tag !== "ellipse") return false
  const [rx, ry] =
    tag === "circle" ? [size(attributes, "r"), size(attributes, "r")] : [size(attributes, "rx"), size(attributes, "ry")]
  const least = Math.min(rx, ry)
  const greatest = Math.max(rx, ry)
  return 2 * least < weight || least < greatest * thinLeast || (rx !== ry && least * least < greatest * weight)
}

function cramped([tag, attributes]: SvgNode, weight: number): boolean {
  if (tag !== "path") return false
  let from: doom.Point = { x: 0, y: 0 }
  for (const segment of doom.pathSegments(String(attributes["d"]), true)) {
    if (segment.kind === "close") continue
    if (segment.kind === "cubic") {
      const { c1, c2, to } = segment
      const radii = [0.02, 0.25, 0.5, 0.75, 0.98].map((t) => {
        const along = (axis: "x" | "y") => {
          const [a, b, c] = [c1[axis] - from[axis], c2[axis] - c1[axis], to[axis] - c2[axis]]
          return [(1 - t) ** 2 * a + 2 * t * (1 - t) * b + t * t * c, 2 * ((1 - t) * (b - a) + t * (c - b))] as const
        }
        const [[dx, ddx], [dy, ddy]] = [along("x"), along("y")]
        return (3 * Math.hypot(dx, dy) ** 3) / Math.abs(dx * ddy - dy * ddx)
      })
      const least = Math.min(...radii)
      if (!(least >= weight * bendLeast || Math.max(...radii) <= least * 1.1)) return true
    }
    from = segment.to
  }
  return false
}

const idle = ([tag, attributes]: SvgNode) => {
  if (tag !== "path") return false
  const kinds = doom.pathSegments(String(attributes["d"]), true).map(({ kind }) => kind)
  return kinds.some((kind, at) => kind === "move" && ["close", "move", undefined].includes(kinds[at + 1]))
}

const unmoved: Place = { matrix: doom.identityMatrix, rounded: doom.identityMatrix, depth: 0 }

class Reading {
  private readonly ids = new Map<string, SvgNode>()
  private readonly used = { shapes: 0, segments: 0, layered: 0 }
  private readonly least: number
  private readonly shiftMost: number
  private readonly farMost: number
  private clipped = false
  private ruled: boolean
  private odd = false

  constructor({ nodes, root = {}, viewBox }: SvgArt, room: Room) {
    const [x = 0, y = 0, w = 0, h = 0] = viewBox.split(" ").map(Number)
    readAll(root, rooted)
    this.ruled = root["clipRule"] === "evenodd"
    this.least = Math.min(room.width / w, room.height / h)
    hold(this.least * Math.min(w, h) >= sideLeast)
    this.shiftMost = Math.max(w, h) * shiftMost
    this.farMost = Math.max(Math.abs(x), Math.abs(y)) + Math.max(w, h) * farMost
    this.name(nodes)
  }

  get clear(): boolean {
    return !(this.clipped && this.ruled)
  }

  private name(nodes: readonly SvgNode[]): void {
    for (const node of nodes) {
      const id = node[1]["id"]
      hold(typeof id !== "string" || !this.ids.has(id))
      if (typeof id === "string") this.ids.set(id, node)
      this.name(node[2] ?? [])
    }
  }

  private spend(what: "shapes" | "segments" | "layered", count = 1): void {
    this.used[what] += count
    hold(this.used[what] <= most[what])
  }

  private gradient(id: string, place: Place): void {
    const found = this.ids.get(id)
    hold(found !== undefined && Object.hasOwn(ramps, found[0]))
    this.spend("layered")
    const [tag, attributes] = found
    const on = attributes["gradientUnits"] === "userSpaceOnUse" ? place : unmoved
    const turned = matrixOf(attributes["gradientTransform"])
    const run = (name: string, fallback: number) => part(String(attributes[name] ?? fallback))
    const [x, y, r] = [run("cx", 0.5), run("cy", 0.5), run("r", 0.5)]
    const ends =
      tag === "linearGradient"
        ? [
            { x: run("x1", 0), y: run("y1", 0) },
            { x: run("x2", 1), y: run("y2", 0) },
          ]
        : [
            { x, y },
            { x: x + r, y },
            { x, y: y + r },
          ]
    const exact = ends.map((end) => doom.applyMatrix(doom.multiplyMatrix(on.matrix, turned), end))
    const painted = ends.map((end) =>
      doom.applyMatrix(doom.multiplyMatrix(on.rounded, roundedOf(turned)), { x: written(end.x), y: written(end.y) }),
    )
    const between = (a: doom.Point, b: doom.Point) => Math.hypot(a.x - b.x, a.y - b.y)
    const reach = Math.min(...exact.slice(1).map((end) => between(end, exact[0]!)))
    hold(exact.every((end, at) => between(end, painted[at]!) <= reach * rampSlipMost))
  }

  private shape(node: SvgNode, look: Look, place: Place): void {
    const points = pointsOf(node)
    this.spend("shapes")
    this.spend("segments", points.length)
    const { reach, far, length, shift } = measured(points, place)
    const { least, most: grown } = stretch(place.matrix)
    hold(reach <= coordinateMost && far <= this.farMost && shift + rounding * grown <= this.shiftMost)
    if (look["fill"] !== "none") {
      if (look["fillRule"] === "evenodd") this.odd = true
      else hold(!this.odd || !knotted(node))
    }
    const stroke = look["stroke"] ?? "none"
    const weight = Number.parseFloat(look["strokeWidth"] ?? "1")
    if (stroke === "none" || weight === 0) return
    const pixel = least * this.least
    hold(weight * pixel >= 1 && grown <= least * unevenMost && !thin(node, weight) && !idle(node))
    hold(weight * pixel < broad || !cramped(node, weight))
    hold(slip(weight) <= Math.min(weight * slipMost, this.shiftMost / grown))
    hold(slip(Number(look["strokeMiterlimit"] ?? "4")) === 0)
    hold((look["strokeLinejoin"] === "round" && look["strokeLinecap"] === "round") || !turned(points))
    const dash = look["strokeDasharray"] ?? "none"
    if (dash !== "none") {
      const parts = listOf(dash).map(Number)
      const run = parts.reduce((sum, each) => sum + each, 0)
      hold(run >= weight && length / run <= most.dashes && !undashed(node))
      hold(look["strokeLinecap"] === "round" || !parts.includes(0))
      const late = parts.reduce((sum, each) => sum + slip(each), 0) * (length / run)
      hold((late + slip(Number.parseFloat(look["strokeDashoffset"] ?? "0"))) * grown <= this.shiftMost)
    }
    hold(!dotted(points, look["strokeLinecap"] === "round" ? dotLeast : 1 / pixel))
  }

  private clip(id: string, place: Place): void {
    const found = this.ids.get(id)
    const shape = found?.[2]?.[0]
    hold(found?.[0] === "clipPath" && found[2]?.length === 1 && shape !== undefined && Object.hasOwn(shapes, shape[0]))
    const own = doom.multiplyMatrix(matrixOf(found[1]["transform"]), matrixOf(shape[1]["transform"]))
    const [matrix, rounded] = [doom.multiplyMatrix(place.matrix, own), doom.multiplyMatrix(place.rounded, own)]
    const { far, shift } = measured(pointsOf(shape), { matrix, rounded })
    const slack = rounding * (stretch(matrix).most + stretch(place.matrix).most)
    hold(far <= this.farMost && shift + slack <= this.shiftMost)
    this.clipped = true
    this.spend("layered")
  }

  private ramp([tag, attributes, children]: SvgNode): void {
    readAll(attributes, ramps[tag]!)
    hold((children ?? []).length >= 2)
    let next = 0
    for (const [name, look, inner] of children ?? []) {
      hold(name === "stop" && (inner ?? []).length === 0)
      readAll(look, stop)
      const at = part(String(look["offset"] ?? "0"))
      hold(at >= next)
      next = at + stopGap
    }
    const user = attributes["gradientUnits"] === "userSpaceOnUse"
    const ends = tag === "linearGradient" ? ["x1", "x2"] : ["cx", "cy", "r"]
    hold(!user || (ends.every((name) => name in attributes) && !JSON.stringify(attributes).includes("%")))
    const turned = matrixOf(attributes["gradientTransform"])
    const { least, most: grown } = stretch(turned)
    hold(least > 0 && turned.every((value, at) => at > 3 || Math.abs(value - roundedOf(turned)[at]!) <= grown / 500))
    const run = (name: string, fallback: number) => part(String(attributes[name] ?? fallback))
    if (tag === "radialGradient") {
      hold(run("r", 0.5) >= gradientLeast)
      for (const [focus, center] of [
        ["fx", "cx"],
        ["fy", "cy"],
      ] as const)
        hold(attributes[focus] === undefined || attributes[focus] === attributes[center])
      return
    }
    hold(Math.hypot(run("x2", 1) - run("x1", 0), run("y2", 0) - run("y1", 0)) >= gradientLeast)
  }

  private placed(attributes: Attributes, place: Place): Place {
    const own = matrixOf(attributes["transform"])
    hold(stretch(own).least > 0 && place.depth < most.depth)
    return {
      matrix: doom.multiplyMatrix(place.matrix, own),
      rounded: doom.multiplyMatrix(place.rounded, roundedOf(own)),
      depth: place.depth + 1,
    }
  }

  read(node: SvgNode, look: Look, place: Place, clips = false): void {
    const [tag, attributes, children = []] = node
    if (Object.hasOwn(ramps, tag)) return this.ramp(node)
    if (tag === "defs" || tag === "clipPath") {
      readAll(
        attributes,
        tag === "defs" ? unseen : { ...unseen, clipPathUnits: oneOf("userSpaceOnUse"), transform: isAscii },
      )
      const inside = tag === "defs" ? place : this.placed(attributes, place)
      for (const child of children) this.read(child, {}, inside, tag === "clipPath")
      return
    }
    const shape = Object.hasOwn(shapes, tag) ? shapes[tag]! : undefined
    hold(shape === undefined ? tag === "g" && !clips : children.length === 0)
    readAll(attributes, { ...placed, ...shape })
    this.ruled ||= shape === undefined && attributes["clipRule"] === "evenodd"
    hold(!clips || attributes["clipPath"] === undefined)
    hold(tag !== "ellipse" || (attributes["rx"] !== undefined && attributes["ry"] !== undefined))
    if (attributes["opacity"] !== undefined && attributes["opacity"] !== "1") this.spend("layered")
    const here = this.placed(attributes, place)
    const clip = linked(attributes["clipPath"])
    if (clip !== undefined) this.clip(clip, here)
    const worn = { ...look, ...(attributes as Look) }
    if (shape === undefined) for (const child of children) this.read(child, worn, here)
    else {
      const fill = linked(worn["fill"])
      if (fill !== undefined) {
        this.gradient(fill, here)
        hold(!idle(node))
      }
      this.shape(node, worn, here)
    }
  }
}

export function plainSvg(bytes: Uint8Array, room: Room): boolean {
  if (bytes.byteLength > most.bytes) return false
  const text = new TextDecoder().decode(bytes)
  const parsed = isPlainText(text) ? parseSvg(bytes) : undefined
  if (parsed === undefined) return false
  const { nodes, root } = parsed.art
  try {
    const reading = new Reading(parsed.art, room)
    for (const node of nodes) reading.read(node, root as Look, unmoved)
    return reading.clear
  } catch (error) {
    if (error instanceof NotPlain) return false
    throw error
  }
}
