import * as doom from "@airdesign/doom"
import { type Area, Content, type Matrix, num, rgb, strokedArea } from "./content.js"
import { pathOps } from "./svg-path.js"

type Gradient = Extract<doom.ResolvedPaint, { kind: "gradient" }>
type Point = readonly [number, number]

const fine = (value: number) => String(Math.round(value * 1e6) / 1e6)

function placed(stops: Gradient["stops"]) {
  let floor = 0
  return stops.map((stop) => {
    floor = Math.max(floor, Math.min(1, Math.max(0, stop.at)))
    return { ...stop, at: floor }
  })
}

export const fades = (paint: doom.ResolvedPaint): paint is Gradient =>
  paint.kind === "gradient" && paint.stops.some(({ opacity = 1 }) => opacity < 1)

export function opacityAt(gradient: Gradient, w: number, h: number): (x: number, y: number) => number {
  const stops = placed(gradient.stops)
  const { center = doom.gradientMiddle, radius = doom.gradientMiddle } = gradient
  const { dx, dy, length } = lineAcross(gradient, w, h)
  const along = (x: number, y: number) =>
    gradient.shape === "radial"
      ? Math.hypot((x / w - center.x) / radius.x, (y / h - center.y) / radius.y)
      : ((x - w / 2) * dx + (y - h / 2) * dy) / length + 0.5
  return (x, y) => {
    const t = along(x, y)
    const next = stops.findIndex(({ at }) => at > t)
    if (next === 0) return stops[0]!.opacity ?? 1
    if (next === -1) return stops.at(-1)!.opacity ?? 1
    const [from, to] = [stops[next - 1]!, stops[next]!]
    return doom.mixedStop(from, to, (t - from.at) / (to.at - from.at)).opacity ?? 1
  }
}

export function stitched<S extends { readonly at: number }>(stops: readonly S[], value: (stop: S) => string): string {
  const ends = [{ ...stops[0]!, at: 0 }, ...stops, { ...stops.at(-1)!, at: 1 }]
  const pieces = ends.slice(1).flatMap((to, at) => (to.at > ends[at]!.at ? [{ from: ends[at]!, to }] : []))
  const segment = ({ from, to }: { from: S; to: S }) =>
    `<< /FunctionType 2 /Domain [0 1] /C0 [${value(from)}] /C1 [${value(to)}] /N 1 >>`
  if (pieces.length === 1) return segment(pieces[0]!)
  const bounds = pieces.slice(1).map(({ from }) => fine(from.at))
  return `<< /FunctionType 3 /Domain [0 1] /Functions [${pieces.map(segment).join(" ")}] /Bounds [${bounds.join(" ")}] /Encode [${pieces.map(() => "0 1").join(" ")}] >>`
}

type Line = (t: number) => Point

function reachOf(stops: Gradient["stops"], shape: Gradient["shape"]): readonly [number, number] {
  const sharpEdge = stops[1]!.at === 0 || stops.at(-2)!.at === 1
  if (!sharpEdge) return [0, 1]
  return shape === "radial" ? [0, 2] : [-1, 2]
}

function shadingOf(gradient: Gradient, line: Line, space: "RGB" | "Gray"): string {
  const stops = placed(doom.straightStops(gradient.stops))
  const [from, to] = reachOf(stops, gradient.shape)
  const spread = stops.map((stop) => ({ ...stop, at: (stop.at - from) / (to - from) }))
  const value = (stop: (typeof stops)[number]) => (space === "RGB" ? rgb(stop.color) : num(stop.opacity ?? 1))
  const domain = `/Function ${stitched(spread, value)} /Extend [true true]`
  if (gradient.shape === "radial")
    return `<< /ShadingType 3 /ColorSpace /Device${space} /Coords [0.5 0.5 0 0.5 0.5 ${fine(to / 2)}] ${domain} >>`
  const [ax, ay] = line(from)
  const [bx, by] = line(to)
  return `<< /ShadingType 2 /ColorSpace /Device${space} /Coords [${[ax, ay, bx, by].map(fine).join(" ")}] ${domain} >>`
}

function paintShading(content: Content, shading: string): Content {
  const { objects } = content.resources
  const ref = objects.ref()
  objects.put(ref, shading)
  return content.op(`${content.resources.shading(ref)} sh`)
}

const masked = (content: Content, mask: Content, area: Area) =>
  content.op(`${content.resources.softMask("Luminosity", mask, area)} gs`)

function radialSpace({ center, radius }: Gradient, { x, y, w, h }: Area): Matrix {
  const { x: cx, y: cy } = center ?? doom.gradientMiddle
  const { x: rx, y: ry } = radius ?? doom.gradientMiddle
  return [w * rx * 2, 0, 0, h * ry * 2, x + (cx - rx) * w, y + (cy - ry) * h]
}

function lineAcross({ angle }: Gradient, w: number, h: number) {
  const radians = (angle * Math.PI) / 180
  const dx = Math.cos(radians)
  const dy = Math.sin(radians)
  return { dx, dy, length: Math.abs(w * dx) + Math.abs(h * dy) }
}

export function paintGradientFill(content: Content, gradient: Gradient, shape: string, w: number, h: number): void {
  if (w <= 0 || h <= 0) return
  const { dx, dy, length } = lineAcross(gradient, w, h)
  const line: Line = (t) => [w / 2 + dx * (t - 0.5) * length, h / 2 + dy * (t - 0.5) * length]
  content.saved(() => {
    content.alpha(gradient.opacity).op(`0 0 ${num(w)} ${num(h)} re W n ${shape} W n`)
    const shaded = (on: Content, space: Parameters<typeof shadingOf>[2]) =>
      paintShading(
        gradient.shape === "radial" ? on.transform(radialSpace(gradient, { x: 0, y: 0, w, h })) : on,
        shadingOf(gradient, line, space),
      )
    if (fades(gradient))
      masked(content, shaded(new Content(content.resources), "Gray"), { x: -1, y: -1, w: w + 2, h: h + 2 })
    shaded(content, "RGB")
  })
}

function cubicRange(a: number, b: number, c: number, d: number): [number, number] {
  const values = [a, d]
  const qa = -a + 3 * b - 3 * c + d
  const qb = 2 * (a - 2 * b + c)
  const qc = b - a
  const roots =
    Math.abs(qa) < 1e-12
      ? Math.abs(qb) < 1e-12
        ? []
        : [-qc / qb]
      : (() => {
          const disc = qb * qb - 4 * qa * qc
          if (disc < 0) return []
          const root = Math.sqrt(disc)
          return [(-qb + root) / (2 * qa), (-qb - root) / (2 * qa)]
        })()
  for (const t of roots)
    if (t > 0 && t < 1) {
      const u = 1 - t
      values.push(u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d)
    }
  return [Math.min(...values), Math.max(...values)]
}

export function opsBounds(ops: string): Area | null {
  const xs: number[] = []
  const ys: number[] = []
  let pen: Point = [0, 0]
  let stack: number[] = []
  for (const token of ops.split(" ")) {
    if (token === "re") {
      const [x, y, w, h] = stack as [number, number, number, number]
      xs.push(x, x + w)
      ys.push(y, y + h)
    } else if (token === "m" || token === "l") {
      pen = [stack[0]!, stack[1]!]
      xs.push(pen[0])
      ys.push(pen[1])
    } else if (token === "c") {
      const [x1, y1, x2, y2, x3, y3] = stack as [number, number, number, number, number, number]
      xs.push(...cubicRange(pen[0], x1, x2, x3))
      ys.push(...cubicRange(pen[1], y1, y2, y3))
      pen = [x3, y3]
    } else if (!/^[a-zA-Z*]+$/.test(token) && token !== "") {
      stack.push(Number(token))
      continue
    }
    stack = []
  }
  if (xs.length === 0) return null
  const x = Math.min(...xs)
  const y = Math.min(...ys)
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }
}

export function paintGradientStroke(
  content: Content,
  gradient: Gradient,
  d: string,
  style: string,
  weight: number,
  matrix: Matrix,
): void {
  const ops = pathOps(d)
  const bounds = opsBounds(ops)
  if (bounds === null || bounds.w <= 0 || bounds.h <= 0) return
  const mask = new Content(content.resources).op(`1 g 1 G ${style} ${ops} S`)
  const radians = (gradient.angle * Math.PI) / 180
  const turn = ([x, y]: Point): Point => [
    0.5 + (x - 0.5) * Math.cos(radians) - (y - 0.5) * Math.sin(radians),
    0.5 + (x - 0.5) * Math.sin(radians) + (y - 0.5) * Math.cos(radians),
  ]
  const [ax, ay] = turn([0, 0])
  const [bx, by] = turn([1, 0])
  const line: Line = (t) => [ax + (bx - ax) * t, ay + (by - ay) * t]
  const space =
    gradient.shape === "radial"
      ? radialSpace(gradient, bounds)
      : ([bounds.w, 0, 0, bounds.h, bounds.x, bounds.y] as const)
  const area = strokedArea(bounds, weight, matrix)
  const faded = () =>
    paintShading(masked(new Content(content.resources), mask, area).transform(space), shadingOf(gradient, line, "Gray"))
  content.saved(() => {
    content.op(`${num(area.x)} ${num(area.y)} ${num(area.w)} ${num(area.h)} re W n`)
    masked(content, fades(gradient) ? faded() : mask, area)
    content.alpha(gradient.opacity).transform(space)
    paintShading(content, shadingOf(gradient, line, "RGB"))
  })
}
