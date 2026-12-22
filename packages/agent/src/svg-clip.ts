import { quote } from "@airdesign/taste"
import * as doom from "@airdesign/doom"

import {
  applied,
  identity,
  initialStyle,
  multiply,
  transformOf,
  type Element,
  type Matrix,
  type Point,
} from "./svg-read.js"
import { childrenOf, frameOf, named, skip, type Layer, type Scope } from "./svg-layers.js"
import { moved } from "./svg-shapes.js"
import { inlined, offset } from "./svg-use.js"
import { pieces, type Segment } from "./vector-path.js"

type Step = Exclude<Segment, { kind: "close" }>
type Run = { readonly start: Point; readonly steps: Step[] }

const leaves = (layers: readonly Layer[]): readonly Layer[] =>
  layers.flatMap((layer) => (layer.type === "frame" ? leaves((layer.children ?? []) as readonly Layer[]) : [layer]))

function turned({ x, y, w, h, rotation }: doom.Props["box"]): Matrix {
  const cos = Math.cos((rotation * Math.PI) / 180)
  const sin = Math.sin((rotation * Math.PI) / 180)
  return [cos, sin, -sin, cos, x + w / 2 - (cos * w) / 2 + (sin * h) / 2, y + h / 2 - (sin * w) / 2 - (cos * h) / 2]
}

function inverted(m: Matrix): Matrix | undefined {
  const det = m[0] * m[3] - m[1] * m[2]
  if (det === 0) return undefined
  return [
    m[3] / det,
    -m[1] / det,
    -m[2] / det,
    m[0] / det,
    (m[2] * m[5] - m[3] * m[4]) / det,
    (m[1] * m[4] - m[0] * m[5]) / det,
  ]
}

function userBox(layers: readonly Layer[], matrix: Matrix) {
  const back = inverted(matrix)
  if (back === undefined) return undefined
  const corners = leaves(layers).flatMap(({ props: { box } }) =>
    [0, box.w].flatMap((x) => [0, box.h].map((y) => applied(multiply(back, turned(box)), { x, y }))),
  )
  const xs = corners.map((p) => p.x)
  const ys = corners.map((p) => p.y)
  const [x, y] = [Math.min(...xs), Math.min(...ys)]
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }
}

function outlineOf({ props: { box, geometry, radius } }: Layer): readonly Segment[] {
  if (geometry?.kind === "path")
    return moved(multiply(turned(box), [box.w, 0, 0, box.h, 0, 0]), doom.pathSegments(geometry.d))
  const corners = typeof radius === "number" ? ([radius, radius, radius, radius] as const) : (radius ?? [0, 0, 0, 0])
  const local =
    geometry?.kind === "ellipse" ? doom.ellipsePath(box.w, box.h) : doom.roundedRectPath(box.w, box.h, corners)
  return moved(turned(box), doom.pathSegments(local))
}

function area(segments: readonly Segment[]): number {
  let sum = 0
  let start: Point = { x: 0, y: 0 }
  let pen = start
  const edge = (to: Point) => {
    sum += pen.x * to.y - to.x * pen.y
    pen = to
  }
  for (const s of segments) {
    if (s.kind === "move") {
      edge(start)
      start = s.to
      pen = s.to
    } else if (s.kind === "close") edge(start)
    else {
      if (s.kind === "cubic") [s.c1, s.c2].forEach(edge)
      edge(s.to)
    }
  }
  edge(start)
  return sum / 2
}

function reversed(segments: readonly Segment[]): Segment[] {
  const runs: Run[] = []
  let start: Point = { x: 0, y: 0 }
  for (const s of segments) {
    if (s.kind === "move") start = s.to
    if (s.kind === "move" || s.kind === "close" || runs.length === 0) runs.push({ start, steps: [] })
    if (s.kind !== "move" && s.kind !== "close") runs.at(-1)!.steps.push(s)
  }
  return runs.flatMap(({ start, steps }) => {
    if (steps.length === 0) return []
    const points = [start, ...steps.map((s) => s.to)]
    const back = steps.map((s, k): Segment =>
      s.kind === "cubic" ? { kind: "cubic", c1: s.c2, c2: s.c1, to: points[k]! } : { kind: "line", to: points[k]! },
    )
    return [{ kind: "move", to: points.at(-1)! }, ...back.reverse(), { kind: "close" }]
  })
}

const solid: doom.Paint = { kind: "solid", color: { var: "text" } }

function maskOf(shapes: readonly Layer[], name: string): Layer | undefined {
  const [only] = shapes
  if (shapes.length === 1 && only !== undefined) {
    const { box, geometry, radius } = only.props
    return {
      type: "shape",
      name,
      props: {
        box,
        ...(geometry === undefined ? {} : { geometry }),
        ...(radius === undefined ? {} : { radius }),
        mask: true,
        fills: [solid],
      },
    }
  }
  const union = shapes.flatMap((shape) => {
    const outline = outlineOf(shape)
    return area(outline) < 0 ? reversed(outline) : outline
  })
  const [part, ...more] = pieces(union, false, false)
  if (part === undefined || more.length > 0) return undefined
  return {
    type: "shape",
    name,
    props: {
      box: { ...part.box, rotation: 0, flipH: false, flipV: false },
      geometry: { kind: "path", d: part.d },
      mask: true,
      fills: [solid],
    },
  }
}

function clipShapes(source: Element, layers: readonly Layer[], scope: Scope): readonly Layer[] | undefined {
  const own = transformOf(source.attrs.transform)
  if (own === undefined) {
    skip(
      scope,
      `The <clipPath> transform "${source.attrs.transform!}" is not one this import reads, so the content shows unclipped.`,
    )
    return undefined
  }
  const bounding = source.attrs.clipPathUnits === "objectBoundingBox"
  const box = bounding ? userBox(layers, scope.matrix) : undefined
  if (bounding && box === undefined) return undefined
  const matrix = multiply(
    multiply(scope.matrix, own),
    box === undefined ? identity : [box.w, 0, 0, box.h, box.x, box.y],
  )
  return leaves(
    childrenOf(source, {
      ...scope,
      matrix,
      style: initialStyle,
      at: `${scope.at} > clipPath#${source.attrs.id ?? ""}`,
    }),
  )
}

const host = (layers: readonly Layer[]) => {
  const [only] = layers
  if (layers.length !== 1 || only?.type !== "frame" || only.props.clip === true) return undefined
  const children = (only.children ?? []) as readonly Layer[]
  return children.some((child) => child.props.mask === true) ? undefined : { frame: only, children }
}

export function clipped(layers: readonly Layer[], clip: string, element: Element, scope: Scope): readonly Layer[] {
  const id = /^url\(\s*['"]?#([^'")\s]+)['"]?\s*\)$/.exec(clip.trim())?.[1]
  const source = id === undefined ? undefined : scope.doc.ids.get(id)
  if (source?.name !== "clipPath") {
    skip(scope, `clip-path ${quote(clip)} names no <clipPath> in this SVG, so the content shows unclipped.`)
    return layers
  }
  if (layers.length === 0) return layers
  const inner = inlined(source, element, element.name === "use" ? offset(element, scope) : scope)
  const shapes = inner === undefined ? undefined : clipShapes(source, layers, inner)
  if (shapes === undefined) return layers
  if (shapes.some((shape) => shape.props.text !== undefined)) {
    skip(
      scope,
      `clip-path ${clip} clips with text, which this import does not draw as a clip, so the content shows unclipped.`,
    )
    return layers
  }
  if (shapes.length === 0) {
    skip(scope, `clip-path ${quote(clip)} holds no shapes, so it hides this content.`)
    return []
  }
  const name = named(source).name
  const held = host(layers)
  const [only] = shapes
  if (shapes.length === 1 && only?.props.geometry?.kind === "rect" && only.props.box.rotation === 0) {
    const { box, radius } = only.props
    const rounded = radius === undefined ? {} : { radius }
    if (held === undefined)
      return [{ type: "frame", name: name ?? "Clip", props: { box, clip: true, ...rounded }, children: layers }]
    const { sizing: _, ...props } = held.frame.props
    return [{ ...held.frame, props: { ...props, box, clip: true, ...rounded } }]
  }
  const mask = maskOf(shapes, name ?? "Mask")
  if (mask === undefined) {
    skip(scope, `clip-path ${quote(clip)} is too detailed for one mask shape, so the content shows unclipped.`)
    return layers
  }
  if (held === undefined) return [frameOf("Mask group", [mask, ...layers])!]
  const { box: _, ...props } = held.frame.props
  return [frameOf(held.frame.name, [mask, ...held.children], props)!]
}
