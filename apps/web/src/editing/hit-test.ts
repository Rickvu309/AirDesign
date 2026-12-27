import * as doom from "@airdesign/doom"
import { type Silhouette } from "@airdesign/render"
import { apply, invert, type Bounds, type Placed, type Point } from "./slide-geometry"

type Skip = (id: doom.NodeId) => boolean

const eps = 1e-4
const emptyBounds: Bounds = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity }
const extents = new WeakMap<Placed, Bounds>()

function inBounds(bounds: Bounds, at: Point, pad: number): boolean {
  return (
    at.x >= bounds.left - pad && at.x <= bounds.right + pad && at.y >= bounds.top - pad && at.y <= bounds.bottom + pad
  )
}

function expandBounds(bounds: Bounds, pad: number): Bounds {
  return pad <= 0
    ? bounds
    : {
        left: bounds.left - pad,
        top: bounds.top - pad,
        right: bounds.right + pad,
        bottom: bounds.bottom + pad,
      }
}

function unionBounds(a: Bounds, b: Bounds): Bounds {
  return {
    left: Math.min(a.left, b.left),
    top: Math.min(a.top, b.top),
    right: Math.max(a.right, b.right),
    bottom: Math.max(a.bottom, b.bottom),
  }
}

function presetBounds(placed: Placed, geometry: Extract<doom.Resolved["geometry"], { kind: "preset" }>): Bounds {
  const { w, h } = placed.node.box
  const paths = doom.presetOutline(geometry.name, w, h, geometry.adjust)
  if (paths === null) return placed.bounds
  let left = Infinity
  let top = Infinity
  let right = -Infinity
  let bottom = -Infinity
  for (const path of paths) {
    for (const ring of path.rings) {
      for (const point of ring) {
        const at = apply(placed.matrix, point)
        if (at.x < left) left = at.x
        if (at.y < top) top = at.y
        if (at.x > right) right = at.x
        if (at.y > bottom) bottom = at.y
      }
    }
  }
  return left <= right ? { left, top, right, bottom } : placed.bounds
}

function ownExtent(placed: Placed): Bounds | null {
  if (placed.reveals !== null) return null
  const { node, bounds } = placed
  const { geometry, stroke, strokes, box } = node
  if (geometry?.kind === "line") {
    if (geometry.label !== undefined || geometry.arrows.some(doom.isCardinality)) return null
    return expandBounds(bounds, (stroke?.weight ?? 1) / 2)
  }
  if (!paints(node)) return emptyBounds
  if (geometry?.kind === "preset") return presetBounds(placed, geometry)
  if (geometry?.kind === "path") {
    const sides = strokes[0]?.kind === "solid" ? stroke?.sides : undefined
    const stroked = stroke !== null && strokes.length > 0 && stroke.weight > 0 && sides === undefined
    if (!stroked) return bounds
    const localBounds = geometry.bounds ?? pathBounds.get(geometry)
    if (localBounds === undefined) return null
    const overhang = Math.max(
      0,
      -localBounds.x,
      -localBounds.y,
      localBounds.x + localBounds.width - box.w,
      localBounds.y + localBounds.height - box.h,
    )
    return expandBounds(bounds, stroke.weight / 2 + overhang)
  }
  return bounds
}

function subtreeExtent(placed: Placed): Bounds | null {
  const cached = extents.get(placed)
  if (cached !== undefined) return cached
  let extent = ownExtent(placed)
  if (extent === null) return null
  if (placed.children.length > 0) {
    if (placed.node.clip) {
      extent = unionBounds(extent, placed.bounds)
    } else {
      for (const child of placed.children) {
        const childExtent = subtreeExtent(child)
        if (childExtent === null) return null
        extent = unionBounds(extent, childExtent)
      }
    }
  }
  extents.set(placed, extent)
  return extent
}

function paints(node: doom.Resolved): boolean {
  if (node.fills.length > 0 || node.strokes.length > 0) return true
  return node.text !== null || node.geometry?.kind === "icon"
}

const within = (plate: { readonly x: number; readonly y: number; readonly w: number; readonly h: number }, at: Point) =>
  at.x >= plate.x && at.y >= plate.y && at.x <= plate.x + plate.w && at.y <= plate.y + plate.h

function bodyHit(placed: Placed, local: Point, reach: number): boolean {
  const { node } = placed
  const { w, h } = node.box
  const { geometry } = node
  if (geometry?.kind === "line") {
    const weight = node.stroke?.weight ?? 1
    const plate = geometry.label
    if (plate !== undefined && within(plate, local)) return true
    return (
      doom.routeDistance(geometry.points, geometry.route === "curve", local, node.radius[0]) <=
        Math.max(reach, weight / 2 + reach / 2) ||
      cardinalityHit(placed, {
        x: local.x - reach,
        y: local.y - reach,
        w: 2 * reach,
        h: 2 * reach,
      })
    )
  }
  if (!paints(node)) return false
  if (geometry?.kind === "ellipse") {
    const across = (local.x - w / 2) / Math.max(w / 2, 1e-6)
    const down = (local.y - h / 2) / Math.max(h / 2, 1e-6)
    return across * across + down * down <= 1
  }
  if (geometry?.kind === "preset") return doom.presetHolds(geometry.name, w, h, geometry.adjust, local, reach)
  const inBox = local.x >= 0 && local.y >= 0 && local.x <= w && local.y <= h
  if (geometry?.kind !== "path") return inBox
  if (inBox && node.text !== null) return true
  return pathHit(node, geometry, local, reach, inBox)
}

function cardinalityHit(
  { node }: Placed,
  rect: { readonly x: number; readonly y: number; readonly w: number; readonly h: number },
  matrix = doom.identityMatrix,
): boolean {
  const { geometry, stroke, strokes, box } = node
  if (
    geometry?.kind !== "line" ||
    stroke === null ||
    stroke.weight <= 0 ||
    strokes.length === 0 ||
    (stroke.sides !== undefined && strokes[0]?.kind === "solid") ||
    !geometry.arrows.some(doom.isCardinality)
  )
    return false
  const place = ({ x, y }: Point) => apply(matrix, { x: box.flipH ? box.w - x : x, y: box.flipV ? box.h - y : y })
  return doom.placeArrowheads(geometry, stroke.weight, place, true).some((head) => head.overlaps(rect))
}

let scratch: CanvasRenderingContext2D | null = null
type PathData = { readonly d: string }
type PathGeometry = Extract<doom.Resolved["geometry"], { kind: "path" }>
const paths = new WeakMap<PathData, Path2D>()
const pathBounds = new WeakMap<PathData, DOMRect>()
const svgNamespace = "http://www.w3.org/2000/svg"
let boundsProbe: SVGPathElement | undefined

function boundsOf(shape: PathData): DOMRect {
  const cached = pathBounds.get(shape)
  if (cached !== undefined) return cached
  if (boundsProbe === undefined) {
    const svg = document.createElementNS(svgNamespace, "svg")
    svg.setAttribute("aria-hidden", "true")
    svg.style.cssText = "position:fixed;width:0;height:0;visibility:hidden;pointer-events:none"
    boundsProbe = document.createElementNS(svgNamespace, "path")
    svg.append(boundsProbe)
    document.body.append(svg)
  }
  boundsProbe.setAttribute("d", shape.d)
  const bounds = boundsProbe.getBBox()
  pathBounds.set(shape, bounds)
  return bounds
}

function pathOf(shape: PathData): Path2D {
  const cached = paths.get(shape)
  if (cached !== undefined) return cached
  const path = new Path2D(shape.d)
  paths.set(shape, path)
  return path
}

function holds(shape: Silhouette, at: Point): boolean {
  scratch ??= document.createElement("canvas").getContext("2d")
  if (scratch === null) return false
  scratch.setTransform(...shape.matrix)
  return scratch.isPointInPath(pathOf(shape), at.x, at.y)
}

function pathHit(node: doom.Resolved, geometry: PathGeometry, local: Point, reach: number, inBox: boolean): boolean {
  const { w, h, flipH, flipV } = node.box
  const x = flipH ? w - local.x : local.x
  const y = flipV ? h - local.y : local.y
  const filled = inBox && node.fills.length > 0
  const { stroke, strokes } = node
  const sides = strokes[0]?.kind === "solid" ? stroke?.sides : undefined
  const width =
    stroke === null || strokes.length === 0 || stroke.weight === 0 ? 0 : Math.max(2 * reach, stroke.weight + reach)
  let stroked = false
  if (width > 0 && sides === undefined) {
    const bounds = geometry.bounds ?? boundsOf(geometry)
    const pad = width / 2
    stroked =
      x >= bounds.x - pad &&
      y >= bounds.y - pad &&
      x <= bounds.x + bounds.width + pad &&
      y <= bounds.y + bounds.height + pad
  }
  if (!filled && !stroked && sides === undefined) return false
  if (filled || stroked) {
    scratch ??= document.createElement("canvas").getContext("2d")
    if (scratch === null) return false
    scratch.resetTransform()
    const path = pathOf(geometry)
    if (filled && scratch.isPointInPath(path, x, y)) return true
    if (stroked) {
      scratch.lineWidth = width
      scratch.lineCap = "round"
      scratch.lineJoin = "round"
      return scratch.isPointInStroke(path, x, y)
    }
  }
  return (
    sides !== undefined &&
    inBox &&
    (y < (sides.t ?? 0) || h - y < (sides.b ?? 0) || x < (sides.l ?? 0) || w - x < (sides.r ?? 0))
  )
}

export function hitChain(
  nodes: readonly Placed[],
  at: Point,
  reach: number,
  skip: Skip = () => false,
): readonly Placed[] | null {
  const pad = reach + eps
  for (let index = nodes.length - 1; index >= 0; index -= 1) {
    const placed = nodes[index]!
    const extent = subtreeExtent(placed)
    if (extent !== null && !inBounds(extent, at, pad)) continue
    if (skip(placed.id)) continue
    if (placed.maskedBy !== null && !holds(placed.maskedBy, at)) continue
    if (placed.reveals !== null) {
      if (holds(placed.reveals, at)) return [placed]
      continue
    }
    const hasChildren = placed.children.length > 0
    const clipped = placed.node.clip
    if (hasChildren && !clipped) {
      const below = hitChain(placed.children, at, reach, skip)
      if (below !== null) return [placed, ...below]
      const own = ownExtent(placed)
      if (own !== null && !inBounds(own, at, pad)) continue
      const local = apply(invert(placed.matrix), at)
      if (bodyHit(placed, local, reach)) return [placed]
      continue
    }
    const local = apply(invert(placed.matrix), at)
    const { w, h } = placed.node.box
    const reachable = !clipped || (local.x >= 0 && local.y >= 0 && local.x <= w && local.y <= h)
    const below = reachable && hasChildren ? hitChain(placed.children, at, reach, skip) : null
    if (below !== null) return [placed, ...below]
    if (bodyHit(placed, local, reach)) return [placed]
  }
  return null
}

export function intersects(
  placed: Placed,
  rect: { readonly left: number; readonly top: number; readonly right: number; readonly bottom: number },
): boolean {
  const { bounds } = placed
  return (
    (bounds.left <= rect.right &&
      bounds.right >= rect.left &&
      bounds.top <= rect.bottom &&
      bounds.bottom >= rect.top) ||
    cardinalityHit(
      placed,
      { x: rect.left, y: rect.top, w: rect.right - rect.left, h: rect.bottom - rect.top },
      placed.matrix,
    )
  )
}
