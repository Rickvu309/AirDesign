import * as doom from "@airdesign/doom"
import type { SvgArt, SvgNode } from "./svg-art.js"
import { parseSvg } from "./svg-xml.js"

type Room = { readonly width: number; readonly height: number }
type Attributes = Readonly<Record<string, unknown>>
type Test = (value: string) => boolean

const most = {
  bytes: 200_000,
  shapes: 1_500,
  segments: 20_000,
  layered: 60,
  dashes: 5_000,
  depth: 24,
  coordinate: 100_000,
}
const rounding = 0.0005
const shiftMost = 1 / 2_000
const gradientLeast = 0.05
const stopGap = 0.1
const dotLeast = 0.005
const unevenMost = 1.01
const thinLeast = 0.1
const farMost = 3
const broad = 8
const bendLeast = 2

const numeral = /^[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[-+]?\d+)?$/i
const isNumber: Test = (value) => numeral.test(value) && Math.abs(Number(value)) <= most.coordinate
const isLength: Test = (value) => isNumber(value.replace(/px$/, ""))
const isSize: Test = (value) => isLength(value) && Number.parseFloat(value) >= 0
const isShare: Test = (value) => isNumber(value) && Number(value) >= 0 && Number(value) <= 1
const isPart: Test = (value) => isNumber(value.replace(/%$/, ""))
const part = (value: string) => Number.parseFloat(value) / (value.endsWith("%") ? 100 : 1)
const isOffset: Test = (value) => isPart(value) && isShare(String(part(value)))
const isSpan: Test = (value) => isPart(value) || isLength(value)
const anything: Test = () => true
const oneOf =
  (...words: readonly string[]): Test =>
  (value) =>
    words.includes(value)

const listOf = (value: string) => value.trim().split(/[\s,]+/)

const hex = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i
const rgb = /^rgb\((\d{1,3}), ?(\d{1,3}), ?(\d{1,3})\)$/
const words = oneOf("black", "white", "red", "green", "blue", "gray", "grey", "yellow", "orange", "silver")
const isInk: Test = (value) =>
  hex.test(value) ||
  words(value) ||
  (rgb
    .exec(value)
    ?.slice(1)
    .every((part) => Number(part) <= 255) ??
    false)
const link = /^url\(#([\w.-]+)\)$/
const linked = (value: unknown) => (typeof value === "string" ? link.exec(value)?.[1] : undefined)
const isColor: Test = (value) => value === "none" || value === "currentColor" || isInk(value)

const isDash: Test = (value) => value === "none" || listOf(value).every((part) => isNumber(part) && Number(part) >= 0)

const unseen: Readonly<Record<string, Test>> = {
  id: anything,
  class: anything,
  "xml:space": anything,
  enableBackground: anything,
  fontFamily: anything,
  fontSize: anything,
  fontStyle: anything,
  fontWeight: anything,
  textAnchor: anything,
  visibility: oneOf("visible"),
  display: oneOf("inline", "block"),
  mixBlendMode: oneOf("normal"),
  isolation: anything,
  overflow: anything,
  paintOrder: oneOf("normal"),
  vectorEffect: oneOf("none"),
  shapeRendering: oneOf("auto", "geometricPrecision"),
}
const inked: Readonly<Record<string, Test>> = {
  ...unseen,
  fill: (value) => isColor(value) || link.test(value),
  fillRule: oneOf("nonzero", "evenodd"),
  fillOpacity: isShare,
  stroke: isColor,
  strokeWidth: isSize,
  strokeOpacity: isShare,
  strokeLinecap: oneOf("butt", "round", "square"),
  strokeLinejoin: oneOf("miter", "round", "bevel"),
  strokeMiterlimit: (value) => isNumber(value) && Number(value) >= 1,
  strokeDasharray: isDash,
  strokeDashoffset: isLength,
  color: isInk,
}
const styled: Readonly<Record<string, Test>> = { ...inked, clipRule: oneOf("nonzero", "evenodd"), opacity: isShare }
const placed = { ...styled, transform: anything, clipPath: (value: string) => link.test(value) }
const rooted = {
  ...inked,
  clipRule: oneOf("nonzero", "evenodd"),
  xmlns: anything,
  width: isSize,
  height: isSize,
  viewBox: anything,
}

const isPoints: Test = (value) => {
  const parts = listOf(value)
  return parts.length >= 4 && parts.length % 2 === 0 && parts.every(isNumber)
}
const shapes: Readonly<Record<string, Readonly<Record<string, Test>>>> = {
  path: { d: (value) => doom.pathSegments(value, true).length > 0 },
  rect: { x: isLength, y: isLength, width: isSize, height: isSize, rx: isSize, ry: isSize },
  circle: { cx: isLength, cy: isLength, r: isSize },
  ellipse: { cx: isLength, cy: isLength, rx: isSize, ry: isSize },
  line: { x1: isLength, y1: isLength, x2: isLength, y2: isLength },
  polyline: { points: isPoints },
  polygon: { points: isPoints },
}
const ramp = {
  id: anything,
  gradientUnits: oneOf("userSpaceOnUse", "objectBoundingBox"),
  gradientTransform: anything,
  spreadMethod: oneOf("pad"),
}
const ramps: Readonly<Record<string, Readonly<Record<string, Test>>>> = {
  linearGradient: { ...ramp, x1: isSpan, y1: isSpan, x2: isSpan, y2: isSpan },
  radialGradient: { ...ramp, cx: isSpan, cy: isSpan, r: isSpan, fx: isSpan, fy: isSpan },
}
const stop = { ...unseen, offset: isOffset, stopColor: isInk, stopOpacity: oneOf("1") }

class NotPlain extends Error {}

function hold(kept: boolean): asserts kept {
  if (!kept) throw new NotPlain()
}

function readAll(attributes: Attributes, tests: Readonly<Record<string, Test>>): void {
  for (const [name, value] of Object.entries(attributes))
    hold(Object.hasOwn(tests, name) && typeof value === "string" && tests[name]!(value))
}

const step = /([a-zA-Z]+)\(([^()]*)\)[\s,]*/y
const steps: Readonly<Record<string, readonly number[]>> = {
  matrix: [6],
  translate: [1, 2],
  scale: [1, 2],
  rotate: [1, 3],
}

function matrixOf(value: unknown): doom.Matrix {
  let matrix = doom.identityMatrix
  if (value === undefined) return matrix
  const text = String(value).trim()
  hold(text !== "")
  for (step.lastIndex = 0; step.lastIndex < text.length;) {
    const [, name = "", args = ""] = step.exec(text) ?? []
    const parts = listOf(args)
    hold(Object.hasOwn(steps, name) && steps[name]!.includes(parts.length) && parts.every(isNumber))
    const [a = 0, b, c, d = 0, e = 0, f = 0] = parts.map(Number)
    const turn = (a * Math.PI) / 180
    const [sin, cos] = [Math.sin(turn), Math.cos(turn)]
    const [x, y] = [b ?? 0, c ?? 0]
    const next: Readonly<Record<string, doom.Matrix>> = {
      matrix: [a, x, y, d, e, f],
      translate: [1, 0, 0, 1, a, x],
      scale: [a, 0, 0, b ?? a, 0, 0],
      rotate: [cos, sin, -sin, cos, x - cos * x + sin * y, y - sin * x - cos * y],
    }
    matrix = doom.multiplyMatrix(matrix, next[name]!)
  }
  return matrix
}

const roundedOf = (matrix: doom.Matrix) =>
  matrix.map((value) => Math.round(value * 1_000) / 1_000) as unknown as doom.Matrix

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
  if (tag === "path")
    return doom.pathSegments(String(attributes["d"]), true).flatMap((segment) => {
      if (segment.kind === "close") return []
      if (segment.kind === "move") return [null, segment.to]
      return segment.kind === "cubic" ? [segment.c1, segment.c2, segment.to] : [segment.to]
    })
  if (tag === "line") return [at("x1", "y1"), at("x2", "y2")]
  if (tag === "polyline" || tag === "polygon") {
    const parts = listOf(String(attributes["points"])).map(Number)
    return parts.flatMap((x, index) => (index % 2 === 0 ? [{ x, y: parts[index + 1]! }] : []))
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
  ]
}

function measured(points: readonly (doom.Point | null)[], { matrix, rounded }: Place) {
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

  private gradient(id: string): void {
    const found = this.ids.get(id)
    hold(found !== undefined && Object.hasOwn(ramps, found[0]))
    this.spend("layered")
  }

  private shape(node: SvgNode, look: Look, place: Place): void {
    const points = pointsOf(node)
    this.spend("shapes")
    this.spend("segments", points.length)
    const { reach, far, length, shift } = measured(points, place)
    const { least, most: grown } = stretch(place.matrix)
    hold(reach <= most.coordinate && far <= this.farMost && shift + rounding * grown <= this.shiftMost)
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
    const dash = look["strokeDasharray"] ?? "none"
    if (dash !== "none") {
      const parts = listOf(dash).map(Number)
      const run = parts.reduce((sum, each) => sum + each, 0)
      hold(run >= weight && length / run <= most.dashes && !undashed(node))
      hold(look["strokeLinecap"] === "round" || !parts.includes(0))
    }
    hold(!dotted(points, look["strokeLinecap"] === "round" ? dotLeast : 1 / pixel))
  }

  private clip(id: string): void {
    const found = this.ids.get(id)
    hold(found?.[0] === "clipPath" && found[2]?.length === 1)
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
        tag === "defs" ? unseen : { ...unseen, clipPathUnits: oneOf("userSpaceOnUse"), transform: anything },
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
    if (attributes["opacity"] !== undefined && attributes["opacity"] !== "1") this.spend("layered")
    const clip = linked(attributes["clipPath"])
    if (clip !== undefined) this.clip(clip)
    const here = this.placed(attributes, place)
    const worn = { ...look, ...(attributes as Look) }
    if (shape === undefined) for (const child of children) this.read(child, worn, here)
    else {
      const fill = linked(worn["fill"])
      if (fill !== undefined) {
        this.gradient(fill)
        hold(!idle(node))
      }
      this.shape(node, worn, here)
    }
  }
}

const inlineStyle = / style="([^"]*)"/g
const styleName = /^\s*([\w-]+)\s*$/

const plainStyles = (text: string) =>
  [...text.matchAll(inlineStyle)].every(([, rules = ""]) =>
    rules
      .split(";")
      .filter((rule) => rule.trim() !== "")
      .every((rule) => {
        const name = styleName
          .exec(rule.split(":", 1)[0]!)?.[1]
          ?.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase())
        return name !== undefined && (Object.hasOwn(styled, name) || name === "stopColor" || name === "stopOpacity")
      }),
  )

export function plainSvg(bytes: Uint8Array, room: Room): boolean {
  if (bytes.byteLength > most.bytes) return false
  const parsed = parseSvg(bytes)
  if (parsed === undefined || !plainStyles(new TextDecoder().decode(bytes))) return false
  const { nodes, root } = parsed.art
  try {
    const reading = new Reading(parsed.art, room)
    for (const node of nodes)
      reading.read(node, root as Look, { matrix: doom.identityMatrix, rounded: doom.identityMatrix, depth: 0 })
    return reading.clear
  } catch (error) {
    if (error instanceof NotPlain) return false
    throw error
  }
}
