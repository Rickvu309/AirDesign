import * as doom from "@airdesign/doom"

import {
  looks,
  named,
  numberAttr,
  placedBox,
  skip,
  strokeWidthOf,
  unrotated,
  weightScale,
  type Layer,
  type Scope,
} from "./svg-layers.js"
import { applied, identity, lengthOf, numbersIn, type Element, type Matrix, type Point } from "./svg-read.js"
import { buttEnds, dashed, outlined, pathLength, straightOf } from "./svg-strokes.js"
import { bounds, pieces, type Segment } from "./vector-path.js"

type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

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

export function rect(element: Element, scope: Scope): readonly Layer[] {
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

export function ellipse(element: Element, scope: Scope): readonly Layer[] {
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

export function path(element: Element, scope: Scope): readonly Layer[] {
  const d = element.attrs.d ?? ""
  const segments = d.trim() === "" ? [] : doom.pathSegments(d, true)
  if (segments.length === 0 && d.trim() !== "") skip(scope, "This path's d is not complete SVG path data.")
  return pathLayers(element, scope, segments)
}

export function line(element: Element, scope: Scope): readonly Layer[] {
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

export function poly(element: Element, scope: Scope): readonly Layer[] {
  const v = numbersIn(element.attrs.points ?? "")
  if (v.length < 4) return []
  const pairs = Array.from(
    { length: Math.floor(v.length / 2) },
    (_, i) => `${i === 0 ? "M" : "L"}${v[2 * i]} ${v[2 * i + 1]}`,
  )
  return pathLayers(element, scope, doom.pathSegments(pairs.join("") + (element.name === "polygon" ? "Z" : "")))
}
