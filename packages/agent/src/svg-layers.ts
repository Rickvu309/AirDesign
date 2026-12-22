import * as doom from "@airdesign/doom"
import { quote } from "@airdesign/taste"

import { clipped } from "./svg-clip.js"
import { paintsOf, strokeStyleOf, type Placed } from "./svg-paint.js"
import {
  applied,
  identity,
  initialStyle,
  lengthOf,
  multiply,
  numbersIn,
  parseSvg,
  styleOf,
  textOf,
  transformOf,
  type Element,
  type Matrix,
  type Point,
  type Style,
} from "./svg-read.js"
import { sheetOf } from "./svg-sheet.js"
import { textLayers } from "./svg-text.js"
import { useLayers } from "./svg-use.js"
import { buttEnds, dashed, outlined, pathLength, straightOf } from "./svg-strokes.js"
import { bounds, pieces, type Segment } from "./vector-path.js"

type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

export type Layer = doom.TreeNode & { readonly props: Partial<doom.Props> & { readonly box: doom.Props["box"] } }
export type Skip = { readonly at: string; readonly note: string }

export type Doc = {
  readonly ids: ReadonlyMap<string, Element>
  readonly viewport: { readonly w: number; readonly h: number }
  readonly skipped: Skip[]
  readonly sheet: (element: Element) => Style
  readonly inlining: readonly Element[]
  readonly inlined: { size: number }
  readonly painted: Painted[]
}

export class SvgRefused extends Error {}

export const refuse = (note: string): never => {
  throw new SvgRefused(note)
}

export type Scope = {
  readonly matrix: Matrix
  readonly style: Style
  readonly at: string
  readonly doc: Doc
}

export const skip = (scope: Scope, note: string) => {
  if (!scope.doc.skipped.some((s) => s.at === scope.at && s.note === note))
    scope.doc.skipped.push({ at: scope.at, note })
}

export const numberAttr = (element: Element, name: string, whole = 0) => lengthOf(element.attrs[name], whole)

const unrotated = (box: Box, rotation = 0): doom.Props["box"] => ({
  ...box,
  rotation,
  flipH: false,
  flipV: false,
})

export function placedBox(m: Matrix, local: Box): { box: Box; rotation: number } | undefined {
  const sx = Math.hypot(m[0], m[1])
  const sy = Math.hypot(m[2], m[3])
  if (sx === 0 || sy === 0 || Math.abs(m[0] * m[2] + m[1] * m[3]) > 1e-6 * sx * sy) return undefined
  const turn = (Math.atan2(m[1], m[0]) * 180) / Math.PI
  const rotation = Math.abs(turn) < 1e-9 ? 0 : Math.round(turn * 1e6) / 1e6
  const center = applied(m, { x: local.x + local.w / 2, y: local.y + local.h / 2 })
  const w = local.w * sx
  const h = local.h * sy
  return { box: { x: center.x - w / 2, y: center.y - h / 2, w, h }, rotation }
}

export const weightScale = (m: Matrix) => Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2]))

const strokeWidthOf = (scope: Scope) =>
  (lengthOf(scope.style["stroke-width"], Math.hypot(scope.doc.viewport.w, scope.doc.viewport.h) / Math.SQRT2) ?? 1) *
  weightScale(scope.matrix)

type Painted = { readonly box: Box; readonly color?: doom.Hex }

const inside = (inner: Box, outer: Box) =>
  inner.x >= outer.x - 0.5 &&
  inner.y >= outer.y - 0.5 &&
  inner.x + inner.w <= outer.x + outer.w + 0.5 &&
  inner.y + inner.h <= outer.y + outer.h + 0.5

const crosses = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h

function backdropOf(painted: readonly Painted[], placed: Placed): doom.Hex | undefined {
  if (placed.rotation !== 0) return undefined
  const under = painted.findLast((each) => crosses(each.box, placed.box))
  return under?.color !== undefined && inside(placed.box, under.box) ? under.color : undefined
}

export function looks(scope: Scope, bounds: Box, placed: Placed, solid = false) {
  const { style } = scope
  const backdrop = backdropOf(scope.doc.painted, placed)
  const paintScope = {
    ids: scope.doc.ids,
    sheet: scope.doc.sheet,
    viewport: scope.doc.viewport,
    skip: (note: string) => skip(scope, note),
    bounds,
    matrix: scope.matrix,
    placed,
    ...(backdrop === undefined ? {} : { backdrop }),
  }
  const fills = paintsOf(style, "fill", paintScope)
  const strokes = paintsOf(style, "stroke", paintScope)
  const width = strokeWidthOf(scope)
  const drawn = strokes.length > 0 && width > 0
  const opacity = Number.parseFloat(style.opacity ?? "1")
  const [only, ...more] = fills
  const opaque =
    solid &&
    placed.rotation === 0 &&
    more.length === 0 &&
    only?.kind === "solid" &&
    typeof only.color === "string" &&
    only.opacity === undefined &&
    !(opacity < 1)
  scope.doc.painted.push({ box: placed.box, ...(opaque ? { color: only.color as doom.Hex } : {}) })
  return {
    fills,
    strokes: drawn ? strokes : [],
    ...(drawn ? { stroke: strokeStyleOf(style, width, paintScope.skip) } : {}),
    ...(Number.isFinite(opacity) && opacity < 1 ? { opacity: Math.max(0, opacity) } : {}),
  }
}

export const named = (element: Element) => {
  const name = element.attrs.id ?? element.attrs["data-name"] ?? element.attrs["aria-label"]
  return name === undefined || name.trim() === "" ? {} : { name: name.slice(0, doom.limits.name) }
}

function closedForm(
  element: Element,
  scope: Scope,
  local: Box,
  geometry: doom.Geometry,
  radius: number,
  outline: () => readonly Segment[],
): readonly Layer[] {
  const placed = placedBox(scope.matrix, local)
  if (placed === undefined || dashOf(element, scope, moved(scope.matrix, outline())) !== undefined)
    return pathLayers(element, scope, outline())
  const scale = Math.hypot(scope.matrix[0], scope.matrix[1])
  return [
    {
      type: "shape",
      ...named(element),
      props: {
        box: unrotated(placed.box, placed.rotation),
        geometry,
        ...(radius > 0 ? { radius: radius * scale } : {}),
        ...looks(scope, local, placed, geometry.kind === "rect"),
      },
    },
  ]
}

export const moved = (m: Matrix, segments: readonly Segment[]): Segment[] =>
  segments.map((s) =>
    s.kind === "close"
      ? s
      : s.kind === "cubic"
        ? { kind: "cubic", c1: applied(m, s.c1), c2: applied(m, s.c2), to: applied(m, s.to) }
        : { kind: s.kind, to: applied(m, s.to) },
  )

function pathLayers(element: Element, scope: Scope, segments: readonly Segment[]): readonly Layer[] {
  const local = bounds(segments)
  if (local === undefined) return []
  const filled = scope.style.fill !== undefined && scope.style.fill !== "none"
  const stroked = scope.style.stroke !== undefined && scope.style.stroke !== "none"
  const cap = scope.style["stroke-linecap"] ?? "butt"
  const width = strokeWidthOf(scope)
  const placed = moved(scope.matrix, segments)
  const dash = stroked && !filled ? dashOf(element, scope, placed) : undefined
  const plain = dash === undefined ? scope : { ...scope, style: { ...scope.style, "stroke-dasharray": "none" } }
  const runs = dash === undefined ? placed : dashed(placed, dash.pattern, dash.offset)
  if (runs.length === 0) return []
  const ends = stroked && !filled && cap !== "round" ? straightOf(runs) : undefined
  if (ends !== undefined && width >= barWidth) {
    const bar = barOf(element, plain, local, ends, cap === "square" ? width / 2 : 0, width)
    if (bar !== undefined) return [bar]
  }
  const outline = stroked && !filled && cap === "butt" && width >= outlineWidth ? outlined(runs, width / 2) : undefined
  if (outline !== undefined) {
    const { style } = plain
    const inked = pathLayers(
      element,
      {
        ...plain,
        matrix: identity,
        style: {
          ...style,
          fill: style.stroke!,
          "fill-opacity": style["stroke-opacity"] ?? "1",
          "fill-rule": "nonzero",
          stroke: "none",
        },
      },
      outline,
    )
    if (inked.length > 0) return inked
  }
  const drawn = stroked && !filled && cap === "butt" ? buttEnds(runs, width / 2) : runs
  const parts = pieces(drawn, !filled, true)
  if (parts.length === 0) {
    skip(scope, "This path is too long for one Doom path layer. Split it into shorter paths.")
    return []
  }
  const evenodd = scope.style["fill-rule"] === "evenodd"
  return parts.map((part) => ({
    type: "shape",
    ...named(element),
    props: {
      box: unrotated(part.box),
      geometry: { kind: "path", d: part.d, ...(evenodd ? { fillRule: "evenodd" as const } : {}) },
      ...looks(plain, local, { box: part.box, rotation: 0 }),
    },
  }))
}

const outlineWidth = 8
const coarseDashes = 12
const longDash = 6

function dashOf(element: Element, scope: Scope, placed: readonly Segment[]) {
  const { style } = scope
  if (style.stroke === undefined || style.stroke === "none" || (style.fill !== undefined && style.fill !== "none"))
    return undefined
  const raw = style["stroke-dasharray"]
  const listed = raw === undefined || raw.trim() === "none" ? [] : numbersIn(raw)
  if (listed.length === 0 || listed.some((n) => !(n >= 0)) || listed.every((n) => n === 0)) return undefined
  const total = pathLength(placed)
  const asked = Number(element.attrs.pathLength)
  const factor = asked > 0 ? total / asked : weightScale(scope.matrix)
  const pattern = (listed.length % 2 === 1 ? [...listed, ...listed] : listed).map((n) => n * factor)
  const period = pattern.reduce((sum, n) => sum + n, 0)
  const long = asked > 0 || Math.max(...pattern) > longDash * strokeWidthOf(scope)
  if (!(period > 0) || total / period > coarseDashes || !long) return undefined
  return { pattern, offset: (lengthOf(style["stroke-dashoffset"]) ?? 0) * factor }
}

const barWidth = 4

function barOf(
  element: Element,
  scope: Scope,
  local: Box,
  [from, to]: readonly [Point, Point],
  reach: number,
  width: number,
): Layer | undefined {
  const length = Math.hypot(to.x - from.x, to.y - from.y) + 2 * reach
  const turn = (Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI
  const rotation = Math.abs(turn) < 1e-9 ? 0 : Math.round(turn * 1e6) / 1e6
  const center = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 }
  const box = { x: center.x - length / 2, y: center.y - width / 2, w: length, h: width }
  const look = looks(scope, local, { box, rotation })
  const [paint, ...more] = look.strokes
  if (paint?.kind !== "solid" || more.length > 0 || look.stroke?.dash !== "solid") return undefined
  return {
    type: "shape",
    ...named(element),
    props: {
      box: unrotated(box, rotation),
      geometry: { kind: "rect" },
      fills: [paint],
      ...(look.opacity === undefined ? {} : { opacity: look.opacity }),
    },
  }
}

const rectOutline = (x: number, y: number, w: number, h: number, rx: number, ry: number): readonly Segment[] =>
  doom.pathSegments(
    rx > 0 && ry > 0
      ? `M${x + rx} ${y}H${x + w - rx}A${rx} ${ry} 0 0 1 ${x + w} ${y + ry}V${y + h - ry}A${rx} ${ry} 0 0 1 ${x + w - rx} ${y + h}H${x + rx}A${rx} ${ry} 0 0 1 ${x} ${y + h - ry}V${y + ry}A${rx} ${ry} 0 0 1 ${x + rx} ${y}Z`
      : `M${x} ${y}H${x + w}V${y + h}H${x}Z`,
  )

const ellipseOutline = (cx: number, cy: number, rx: number, ry: number): readonly Segment[] =>
  doom.pathSegments(
    `M${cx + rx} ${cy}A${rx} ${ry} 0 0 1 ${cx} ${cy + ry}A${rx} ${ry} 0 0 1 ${cx - rx} ${cy}A${rx} ${ry} 0 0 1 ${cx} ${cy - ry}A${rx} ${ry} 0 0 1 ${cx + rx} ${cy}Z`,
  )

function rect(element: Element, scope: Scope): readonly Layer[] {
  const { w: vw, h: vh } = scope.doc.viewport
  const x = numberAttr(element, "x", vw) ?? 0
  const y = numberAttr(element, "y", vh) ?? 0
  const w = numberAttr(element, "width", vw) ?? 0
  const h = numberAttr(element, "height", vh) ?? 0
  if (!(w > 0 && h > 0)) return []
  const rxAsked = numberAttr(element, "rx", vw)
  const ryAsked = numberAttr(element, "ry", vh)
  const rx = Math.min(w / 2, Math.max(0, rxAsked ?? ryAsked ?? 0))
  const ry = Math.min(h / 2, Math.max(0, ryAsked ?? rxAsked ?? 0))
  const outline = () => rectOutline(x, y, w, h, rx, ry)
  const sx = Math.hypot(scope.matrix[0], scope.matrix[1])
  const sy = Math.hypot(scope.matrix[2], scope.matrix[3])
  if (Math.abs(rx * sx - ry * sy) > 1e-6) return pathLayers(element, scope, outline())
  return closedForm(element, scope, { x, y, w, h }, { kind: "rect" }, rx, outline)
}

function ellipse(element: Element, scope: Scope): readonly Layer[] {
  const { w: vw, h: vh } = scope.doc.viewport
  const cx = numberAttr(element, "cx", vw) ?? 0
  const cy = numberAttr(element, "cy", vh) ?? 0
  const r = numberAttr(element, "r", Math.hypot(vw, vh) / Math.SQRT2)
  const rx = element.name === "circle" ? r : (numberAttr(element, "rx", vw) ?? numberAttr(element, "ry", vh))
  const ry = element.name === "circle" ? r : (numberAttr(element, "ry", vh) ?? rx)
  if (rx === undefined || ry === undefined || !(rx > 0 && ry > 0)) return []
  return closedForm(element, scope, { x: cx - rx, y: cy - ry, w: 2 * rx, h: 2 * ry }, { kind: "ellipse" }, 0, () =>
    ellipseOutline(cx, cy, rx, ry),
  )
}

function path(element: Element, scope: Scope): readonly Layer[] {
  const d = element.attrs.d ?? ""
  const segments = d.trim() === "" ? [] : doom.pathSegments(d, true)
  if (segments.length === 0 && d.trim() !== "") skip(scope, "This path's d is not complete SVG path data.")
  return pathLayers(element, scope, segments)
}

function line(element: Element, scope: Scope): readonly Layer[] {
  const { w: vw, h: vh } = scope.doc.viewport
  const [x1, y1, x2, y2] = [
    numberAttr(element, "x1", vw) ?? 0,
    numberAttr(element, "y1", vh) ?? 0,
    numberAttr(element, "x2", vw) ?? 0,
    numberAttr(element, "y2", vh) ?? 0,
  ]
  return pathLayers(
    element,
    { ...scope, style: { ...scope.style, fill: "none" } },
    doom.pathSegments(`M${x1} ${y1}L${x2} ${y2}`),
  )
}

function poly(element: Element, scope: Scope): readonly Layer[] {
  const v = numbersIn(element.attrs.points ?? "")
  if (v.length < 4) return []
  const pairs = Array.from(
    { length: Math.floor(v.length / 2) },
    (_, i) => `${i === 0 ? "M" : "L"}${v[2 * i]} ${v[2 * i + 1]}`,
  )
  return pathLayers(element, scope, doom.pathSegments(pairs.join("") + (element.name === "polygon" ? "Z" : "")))
}

const silent = new Set([
  "defs",
  "title",
  "desc",
  "metadata",
  "style",
  "linearGradient",
  "radialGradient",
  "pattern",
  "clipPath",
  "symbol",
  "script",
])

export type Maker = (element: Element, scope: Scope) => readonly Layer[]

const makers: Readonly<Record<string, Maker>> = {
  g: group,
  a: group,
  switch: group,
  svg: nested,
  rect,
  circle: ellipse,
  ellipse,
  path,
  line,
  polyline: poly,
  polygon: poly,
  text: textLayers,
  use: useLayers,
}

export function childScope(element: Element, parent: Scope, at: string): Scope | undefined {
  const style = styleOf(element, parent.style, parent.doc.sheet(element))
  const own = transformOf(element.attrs.transform)
  const scope = { matrix: multiply(parent.matrix, own ?? identity), style, at, doc: parent.doc }
  if (own === undefined) {
    skip(
      scope,
      `transform ${quote(element.attrs.transform!)} is not one this import reads, so this element is left out.`,
    )
    return undefined
  }
  return scope
}

export function childrenOf(element: Element, scope: Scope): readonly Layer[] {
  const counts = new Map<string, number>()
  return element.children.flatMap((child) => {
    if (typeof child === "string") return []
    const n = (counts.get(child.name) ?? 0) + 1
    counts.set(child.name, n)
    const label = child.attrs.id ? `#${quote(child.attrs.id)}` : `${quote(child.name)}[${String(n)}]`
    return drawn(child, scope, scope.at === "" ? label : `${scope.at} > ${label}`)
  })
}

export function drawn(element: Element, parent: Scope, at: string): readonly Layer[] {
  if (silent.has(element.name)) return []
  const scope = childScope(element, parent, at)
  if (scope === undefined) return []
  const { style } = scope
  if (style.display === "none") return []
  const make = makers[element.name]
  if (make === undefined) {
    skip(scope, `The ${quote(element.name)} element has no Doom layer, so it is left out.`)
    return []
  }
  if ((style.visibility === "hidden" || style.visibility === "collapse") && !(element.name in groupish)) return []
  for (const effect of ["mask", "filter"] as const)
    if (style[effect] !== undefined && style[effect] !== "none")
      skip(scope, `${effect} ${quote(style[effect])} is not drawn. Use clip-path to clip, and draw shadows as shapes.`)
  const layers = make(element, scope)
  const clip = style["clip-path"]
  return clip === undefined || clip === "none" ? layers : clipped(layers, clip, element, scope)
}

const groupish = { g: true, a: true, switch: true, svg: true }

export function boxAround(layers: readonly Layer[]): Box | undefined {
  if (layers.length === 0) return undefined
  const boxes = layers.map((layer) => layer.props.box)
  const x = Math.min(...boxes.map((b) => b.x))
  const y = Math.min(...boxes.map((b) => b.y))
  return {
    x,
    y,
    w: Math.max(...boxes.map((b) => b.x + b.w)) - x,
    h: Math.max(...boxes.map((b) => b.y + b.h)) - y,
  }
}

export function frameOf(
  name: string | undefined,
  layers: readonly Layer[],
  extra: Partial<doom.Props> = {},
): Layer | undefined {
  const box = boxAround(layers)
  if (box === undefined) return undefined
  return {
    type: "frame",
    ...(name === undefined ? {} : { name }),
    props: { sizing: { w: "hug", h: "hug" }, ...extra, box: unrotated(box) },
    children: layers,
  }
}

export function group(element: Element, scope: Scope): readonly Layer[] {
  const layers = childrenOf(element, scope)
  const opacity = Number.parseFloat(scope.style.opacity ?? "1")
  const faded = Number.isFinite(opacity) && opacity < 1 ? { opacity: Math.max(0, opacity) } : {}
  const { name } = named(element)
  if (layers.length === 1 && name === undefined) {
    const only = layers[0]!
    const kept = (only.props.opacity ?? 1) * (faded.opacity ?? 1)
    return [{ ...only, props: { ...only.props, ...(kept < 1 ? { opacity: kept } : {}) } }]
  }
  const frame = frameOf(name ?? "Group", layers, faded)
  return frame === undefined ? [] : [frame]
}

function viewBoxOf(element: Element): Box | undefined {
  const v = numbersIn(element.attrs.viewBox ?? "")
  return v.length === 4 && v[2]! > 0 && v[3]! > 0 ? { x: v[0]!, y: v[1]!, w: v[2]!, h: v[3]! } : undefined
}

export function fitted(
  view: Box | undefined,
  port: Box,
  aspect: string | undefined,
  onSkip: (note: string) => void,
): Matrix {
  if (view === undefined) return [1, 0, 0, 1, port.x, port.y]
  const [align = "xMidYMid", rule = "meet"] = (aspect ?? "")
    .trim()
    .split(/\s+/)
    .filter((part) => part !== "")
  const sx = port.w / view.w
  const sy = port.h / view.h
  if (align === "none") return [sx, 0, 0, sy, port.x - view.x * sx, port.y - view.y * sy]
  const scale = rule === "slice" ? Math.max(sx, sy) : Math.min(sx, sy)
  if (rule === "slice") onSkip("preserveAspectRatio slice does not clip the overflow.")
  const along = (mode: string | undefined, room: number) => (mode === "Min" ? 0 : mode === "Max" ? room : room / 2)
  const match = /^x(Min|Mid|Max)Y(Min|Mid|Max)$/.exec(align)
  const dx = along(match?.[1], port.w - view.w * scale)
  const dy = along(match?.[2], port.h - view.h * scale)
  return [scale, 0, 0, scale, port.x + dx - view.x * scale, port.y + dy - view.y * scale]
}

function nested(element: Element, scope: Scope): readonly Layer[] {
  const { w: vw, h: vh } = scope.doc.viewport
  const view = viewBoxOf(element)
  const port = {
    x: numberAttr(element, "x", vw) ?? 0,
    y: numberAttr(element, "y", vh) ?? 0,
    w: numberAttr(element, "width", vw) ?? view?.w ?? vw,
    h: numberAttr(element, "height", vh) ?? view?.h ?? vh,
  }
  const inner = {
    ...scope,
    matrix: multiply(
      scope.matrix,
      fitted(view, port, element.attrs.preserveAspectRatio, (note) => skip(scope, note)),
    ),
    doc: { ...scope.doc, viewport: view ?? port },
  }
  return group(element, inner)
}

const indexed = (root: Element) => {
  const ids = new Map<string, Element>()
  const walk = (element: Element) => {
    if (element.attrs.id !== undefined && !ids.has(element.attrs.id)) ids.set(element.attrs.id, element)
    for (const child of element.children) if (typeof child !== "string") walk(child)
  }
  walk(root)
  return ids
}

export type Compiled = { readonly piece: Layer; readonly skipped: readonly Skip[] }

export function compileSvg(svg: string, box: Box | undefined, name: string | undefined): Compiled | string {
  const root = parseSvg(svg)
  if (typeof root === "string") return root
  const view = viewBoxOf(root)
  const width = lengthOf(root.attrs.width, view?.w ?? 0)
  const height = lengthOf(root.attrs.height, view?.h ?? 0)
  const own = { x: 0, y: 0, w: width ?? view?.w ?? 0, h: height ?? view?.h ?? 0 }
  const skipped: Skip[] = []
  const doc: Doc = {
    ids: indexed(root),
    viewport: view ?? own,
    skipped,
    sheet: sheetOf(root, (note) => skipped.push({ at: "style", note })),
    inlining: [],
    inlined: { size: 0 },
    painted: [],
  }
  const top: Scope = { matrix: identity, style: initialStyle, at: "", doc }
  const fit = view ?? (own.w > 0 && own.h > 0 ? own : undefined)
  if (box !== undefined && fit === undefined)
    return "To fit the SVG into box, give the <svg> a viewBox or a width and height."
  const place = box ?? (fit === undefined ? undefined : own)
  const matrix =
    place === undefined ? identity : fitted(fit, place, root.attrs.preserveAspectRatio, (note) => skip(top, note))
  const scope: Scope = { ...top, matrix, style: styleOf(root, initialStyle, doc.sheet(root)) }
  let layers: readonly Layer[]
  try {
    layers = childrenOf(root, scope)
  } catch (error) {
    if (error instanceof SvgRefused) return error.message
    throw error
  }
  const title = root.children.find((child): child is Element => typeof child !== "string" && child.name === "title")
  const frame = frameOf(
    name ?? (title === undefined ? undefined : textOf(title).trim().slice(0, doom.limits.name)) ?? "Drawing",
    layers,
  )
  if (frame === undefined) return "The SVG draws nothing visible. Give it shapes, paths or text with a fill or stroke."
  return { piece: frame, skipped: doc.skipped }
}

export function relativeTo(layer: Layer, origin: { readonly x: number; readonly y: number }): doom.TreeNode {
  const { box } = layer.props
  return {
    ...layer,
    props: { ...layer.props, box: { ...box, x: box.x - origin.x, y: box.y - origin.y } },
    ...(layer.children === undefined
      ? {}
      : { children: (layer.children as readonly Layer[]).map((child) => relativeTo(child, box)) }),
  }
}
