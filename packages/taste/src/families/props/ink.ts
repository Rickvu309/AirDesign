import { ribbon, type Paint, type ShapeDef, type Stroke, type Values } from "../shapes/index.js"

export type Point = readonly [number, number]
export type Width = readonly [number, number, number]

const r = (n: number) => Math.round(n * 100) / 100
const xy = ([x, y]: Point) => String(r(x)) + " " + String(r(y))

export const choice = (first: string, ...others: string[]) =>
  ({ kind: "choice", values: [first, ...others], default: first }) as const
export const flag = (on = false) => ({ kind: "flag", default: on }) as const
export const range = (min: number, initial: number, max: number) =>
  ({ kind: "number", min, max, default: initial }) as const
export const seed = range(0, 7, 9999)

export const poly = (points: readonly Point[], closed = true) => "M" + points.map(xy).join("L") + (closed ? "Z" : "")
export const lines = (...runs: readonly (readonly Point[])[]) => runs.map((run) => poly(run, false)).join("")
export const rect = (x: number, y: number, w: number, h: number) =>
  poly([
    [x, y],
    [x + w, y],
    [x + w, y + h],
    [x, y + h],
  ])

export function oval(cx: number, cy: number, rx: number, ry = rx) {
  const a = rx * 0.5523,
    b = ry * 0.5523
  const p = (x: number, y: number) => xy([x, y])
  return (
    `M${p(cx - rx, cy)}C${p(cx - rx, cy - b)} ${p(cx - a, cy - ry)} ${p(cx, cy - ry)}` +
    `C${p(cx + a, cy - ry)} ${p(cx + rx, cy - b)} ${p(cx + rx, cy)}` +
    `C${p(cx + rx, cy + b)} ${p(cx + a, cy + ry)} ${p(cx, cy + ry)}` +
    `C${p(cx - a, cy + ry)} ${p(cx - rx, cy + b)} ${p(cx - rx, cy)}Z`
  )
}

export function rounded(x: number, y: number, w: number, h: number, c: number) {
  const p = (a: number, b: number) => xy([a, b])
  return (
    `M${p(x + c, y)}L${p(x + w - c, y)}Q${p(x + w, y)} ${p(x + w, y + c)}L${p(x + w, y + h - c)}` +
    `Q${p(x + w, y + h)} ${p(x + w - c, y + h)}L${p(x + c, y + h)}Q${p(x, y + h)} ${p(x, y + h - c)}` +
    `L${p(x, y + c)}Q${p(x, y)} ${p(x + c, y)}Z`
  )
}

export const around = (cx: number, cy: number, rx: number, ry: number, from: number, to: number, steps = 24) =>
  Array.from({ length: steps + 1 }, (_, i): Point => {
    const a = ((from + ((to - from) * i) / steps) * Math.PI) / 180
    return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)]
  })

export const bend = (a: Point, c: Point, b: Point, steps = 16) =>
  Array.from({ length: steps + 1 }, (_, i): Point => {
    const t = i / steps,
      u = 1 - t
    return [u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]]
  })

export const swell = (points: readonly Point[], widest: number, ends = 0.05): Width[] =>
  points.map(([x, y], i) => [x, y, widest * Math.max(ends, Math.sin((Math.PI * i) / Math.max(points.length - 1, 1)))])

export const spread = (count: number, each: (i: number, t: number) => string) =>
  Array.from({ length: count }, (_, i) => each(i, count > 1 ? i / (count - 1) : 0.5)).join("")

export const outline = (points: readonly Width[]) => {
  const side = (s: number) =>
    points.map(([x, y, w], i): Point => {
      const [ax, ay] = points[Math.max(i - 1, 0)]!
      const [bx, by] = points[Math.min(i + 1, points.length - 1)]!
      const l = Math.hypot(bx - ax, by - ay) || 1
      return [x - (s * (by - ay) * w) / 2 / l, y + (s * (bx - ax) * w) / 2 / l]
    })
  return poly([...side(1), ...side(-1).reverse()])
}

export type Pen = {
  readonly fill: (name: string, d: string, paint?: Paint) => void
  readonly line: (name: string, d: string, weight?: number, paint?: Paint) => void
  readonly face: (name: string, d: string, paint?: Paint, weight?: number) => void
  readonly taper: (name: string, points: readonly Width[], paint?: Paint) => void
  readonly random: () => number
}

export const heavy = 2.2
export const mid = 1.15
export const fine = 0.6

export function prop(
  about: string,
  box: Point,
  grip: Point | ((values: Values) => Point),
  params: ShapeDef["params"],
  draw: (p: Pen, values: Values) => void,
): ShapeDef {
  const unit = (Math.max(box[0], box[1]) / 150) ** 0.6
  return {
    about,
    category: "props",
    box: [box[0], box[1]],
    params,
    draw(values) {
      const strokes: Stroke[] = []
      let state = (Number(values.seed ?? 7) * 2654435761) >>> 0
      const random = () => {
        state = (Math.imul(1664525, state) + 1013904223) >>> 0
        return state / 4294967296
      }
      const width = (n: number) => r(n * unit)
      const pen: Pen = {
        fill: (name, d, paint = "ink") => void strokes.push({ name, d, fill: paint }),
        line: (name, d, weight = mid, paint = "ink") =>
          void strokes.push({ name, d, stroke: paint, width: width(weight) }),
        face(name, d, paint = "paper", weight = heavy) {
          if (paint === "tone" || paint === "shade") {
            strokes.push({ name, d, fill: "paper" })
            strokes.push({ name, d, fill: paint })
            strokes.push({ name, d, stroke: "ink", width: width(weight) })
          } else strokes.push({ name, d, fill: paint, stroke: "ink", width: width(weight) })
        },
        taper: (name, points, paint = "ink") => void strokes.push({ name, d: ribbon(points), fill: paint }),
        random,
      }
      draw(pen, values)
      const [gx, gy] = typeof grip === "function" ? grip(values) : grip
      return strokes.map((stroke) => ({
        ...stroke,
        d: stroke.d.replace(/(-?\d{1,7}(?:\.\d{1,7})?) (-?\d{1,7}(?:\.\d{1,7})?)/g, (_, a: string, b: string) =>
          xy([Number(a) - gx, Number(b) - gy]),
        ),
      }))
    },
  }
}

export function tube(
  p: Pen,
  name: string,
  path: readonly Point[],
  width: number,
  paint: Paint = "paper",
  weight = mid,
) {
  p.face(name, outline(path.map(([x, y]): Width => [x, y, width])), paint, weight)
}

export function pts(text: string): Point[] {
  const n = text.split(" ").map(Number)
  return Array.from({ length: n.length / 2 }, (_, i): Point => [n[2 * i]!, n[2 * i + 1]!])
}
