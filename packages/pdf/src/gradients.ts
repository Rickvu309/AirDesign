import type * as doom from "@airdesign/doom"
import { Content, type Matrix, num, rgb } from "./content.js"
import { pathOps } from "./svg-path.js"

type Gradient = Extract<doom.ResolvedPaint, { kind: "gradient" }>
type Point = readonly [number, number]

const fine = (value: number) => String(Math.round(value * 1e6) / 1e6)

function stopsOf(gradient: Gradient) {
  let floor = 0
  return gradient.stops.map(({ at, color }) => {
    floor = Math.max(floor, Math.min(1, Math.max(0, at)))
    return { at: floor, color }
  })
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

function shadingOf(gradient: Gradient, line: (t: number) => Point, circle: Point | null): string {
  const domain = `/Function ${stitched(stopsOf(gradient), (stop) => rgb(stop.color))} /Extend [true true]`
  if (circle !== null) {
    const [cx, cy] = circle
    return `<< /ShadingType 3 /ColorSpace /DeviceRGB /Coords [${fine(cx)} ${fine(cy)} 0 ${fine(cx)} ${fine(cy)} 0.5] ${domain} >>`
  }
  const [ax, ay] = line(0)
  const [bx, by] = line(1)
  return `<< /ShadingType 2 /ColorSpace /DeviceRGB /Coords [${[ax, ay, bx, by].map(fine).join(" ")}] ${domain} >>`
}

function paintShading(
  content: Content,
  gradient: Gradient,
  space: Matrix,
  line: (t: number) => Point,
  radial: boolean,
) {
  const ref = content.resources.objects.ref()
  content.resources.objects.put(ref, shadingOf(gradient, line, radial ? [0.5, 0.5] : null))
  const name = content.resources.shading(ref)
  content.transform(space).op(`${name} sh`)
}

export function paintGradientFill(content: Content, gradient: Gradient, shape: string, w: number, h: number): void {
  if (w <= 0 || h <= 0) return
  const radians = (gradient.angle * Math.PI) / 180
  const dx = Math.cos(radians)
  const dy = Math.sin(radians)
  const length = Math.abs(w * dx) + Math.abs(h * dy)
  content.saved(() => {
    content.alpha(gradient.opacity).op(`0 0 ${num(w)} ${num(h)} re W n ${shape} W n`)
    if (gradient.shape === "radial") paintShading(content, gradient, [w, 0, 0, h, 0, 0], () => [0, 0], true)
    else
      paintShading(
        content,
        gradient,
        [1, 0, 0, 1, 0, 0],
        (t) => [w / 2 + dx * (t - 0.5) * length, h / 2 + dy * (t - 0.5) * length],
        false,
      )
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

export function opsBounds(ops: string): { x: number; y: number; w: number; h: number } | null {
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

export function paintGradientStroke(content: Content, gradient: Gradient, d: string, style: string): void {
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
  content.saved(() => {
    content.op(`${content.resources.softMask("Luminosity", mask)} gs`).alpha(gradient.opacity)
    paintShading(
      content,
      gradient,
      [bounds.w, 0, 0, bounds.h, bounds.x, bounds.y],
      (t) => [ax + (bx - ax) * t, ay + (by - ay) * t],
      gradient.shape === "radial",
    )
  })
}
