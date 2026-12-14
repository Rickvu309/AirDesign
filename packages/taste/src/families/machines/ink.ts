import { ribbon, type Paint, type Param, type ShapeDef, type Stroke, type Values } from "../shapes/index.js"

export type Point = readonly [number, number]

const r = (n: number) => Math.round(n * 100) / 100
const xy = ([x, y]: Point) => String(r(x)) + " " + String(r(y))

export const choice = (first: string, ...others: string[]): Param => ({
  kind: "choice",
  values: [first, ...others],
  default: first,
})
export const flag = (on = false): Param => ({ kind: "flag", default: on })
export const range = (min: number, initial: number, max: number): Param => ({
  kind: "number",
  min,
  max,
  default: initial,
})
export const seed = range(0, 7, 9999)
export const plating = choice("light", "dark")

export const heavy = 2.2
export const mid = 1.15
export const fine = 0.6

export function pts(text: string): Point[] {
  const n = text.split(" ").map(Number)
  return Array.from({ length: n.length / 2 }, (_, i): Point => [n[2 * i]!, n[2 * i + 1]!])
}

export const poly = (points: readonly Point[], closed = true) => "M" + points.map(xy).join("L") + (closed ? "Z" : "")
export const shape = (text: string) => poly(pts(text))
export const lines = (...runs: readonly (readonly Point[])[]) =>
  runs
    .filter((run) => run.length > 1)
    .map((run) => poly(run, false))
    .join("")
export const segs = (text: string) => {
  const p = pts(text)
  return Array.from({ length: p.length / 2 }, (_, i) => poly([p[2 * i]!, p[2 * i + 1]!], false)).join("")
}
export const rect = (x: number, y: number, w: number, h: number) =>
  shape(`${x} ${y} ${x + w} ${y} ${x + w} ${y + h} ${x} ${y + h}`)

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

export const bend = (a: Point, c: Point, b: Point, steps = 12) =>
  Array.from({ length: steps + 1 }, (_, i): Point => {
    const t = i / steps,
      u = 1 - t
    return [u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]]
  })

export const spread = (count: number, each: (i: number, t: number) => string) =>
  Array.from({ length: count }, (_, i) => each(i, count > 1 ? i / (count - 1) : 0.5)).join("")

export const lerp = (a: Point, b: Point, t: number): Point => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]

export const swell = (points: readonly Point[], widest: number, ends = 0.05) =>
  points.map(
    ([x, y], i) => [x, y, widest * Math.max(ends, Math.sin((Math.PI * i) / Math.max(points.length - 1, 1)))] as const,
  )

export function band(a: Point, b: Point, wa: number, wb = wa): [Point, Point, Point, Point] {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
  const nx = -(b[1] - a[1]) / l,
    ny = (b[0] - a[0]) / l
  return [
    [a[0] + (nx * wa) / 2, a[1] + (ny * wa) / 2],
    [b[0] + (nx * wb) / 2, b[1] + (ny * wb) / 2],
    [b[0] - (nx * wb) / 2, b[1] - (ny * wb) / 2],
    [a[0] - (nx * wa) / 2, a[1] - (ny * wa) / 2],
  ]
}

export function hatch(x: number, y: number, w: number, h: number, step: number, slant = 0.6) {
  const run = h * Math.abs(slant)
  const count = Math.max(1, Math.floor((w + run) / step))
  const flip = (px: number) => (slant < 0 ? 2 * x + w - px : px)
  return spread(count, (i) => {
    const s = x - run + (i + 0.5) * step
    const t0 = run ? Math.max(0, (x - s) / run) : 0
    const t1 = run ? Math.min(1, (x + w - s) / run) : 1
    if (t1 - t0 < 0.05) return ""
    return lines([
      [flip(s + run * t0), y + h - h * t0],
      [flip(s + run * t1), y + h - h * t1],
    ])
  })
}

export type Pen = {
  readonly fill: (name: string, d: string, paint?: Paint) => void
  readonly line: (name: string, d: string, weight?: number, paint?: Paint) => void
  readonly face: (name: string, d: string, paint?: Paint, weight?: number) => void
  readonly taper: (name: string, points: readonly (readonly [number, number, number])[], paint?: Paint) => void
  readonly random: () => number
}

export function machine(
  about: string,
  box: Point,
  params: ShapeDef["params"],
  draw: (p: Pen, values: Values) => void,
): ShapeDef {
  const unit = (Math.max(box[0], box[1]) / 150) ** 0.6
  const [cx, cy] = [box[0] / 2, box[1] / 2]
  return {
    about,
    category: "machines",
    box: [box[0], box[1]],
    params,
    draw(values) {
      const strokes: Stroke[] = []
      let state = (Number(values.seed ?? 7) * 2654435761 + 97) >>> 0
      const random = () => {
        state = (Math.imul(1664525, state) + 1013904223) >>> 0
        return state / 4294967296
      }
      const width = (n: number) => r(n * unit)
      const push = (stroke: Stroke) => {
        if (stroke.d) strokes.push(stroke)
      }
      const pen: Pen = {
        fill: (name, d, paint = "ink") => push({ name, d, fill: paint }),
        line: (name, d, weight = mid, paint = "ink") => push({ name, d, stroke: paint, width: width(weight) }),
        face(name, d, paint = "paper", weight = heavy) {
          if (paint === "tone" || paint === "shade") {
            push({ name, d, fill: "paper" })
            push({ name, d, fill: paint })
            push({ name, d, stroke: "ink", width: width(weight) })
          } else push({ name, d, fill: paint, stroke: "ink", width: width(weight) })
        },
        taper: (name, points, paint = "ink") => push({ name, d: ribbon(points), fill: paint }),
        random,
      }
      draw(pen, values)
      return strokes.map((stroke) => ({
        ...stroke,
        d: stroke.d.replace(/(-?\d{1,7}(?:\.\d{1,7})?) (-?\d{1,7}(?:\.\d{1,7})?)/g, (_, a: string, b: string) =>
          xy([Number(a) - cx, Number(b) - cy]),
        ),
      }))
    },
  }
}

export function rivets(p: Pen, points: readonly Point[], size = 1.2) {
  p.fill("Rivets", points.map(([x, y]) => oval(x, y, size)).join(""))
}

export function tube(p: Pen, name: string, a: Point, b: Point, w: number, paint: Paint = "paper", weight = mid) {
  p.face(name, poly(band(a, b, w)), paint, weight)
}

export function wheel(p: Pen, cx: number, cy: number, radius: number, lugs = 6, tread = true, rim = 0.62) {
  p.face("Tyre", oval(cx, cy, radius), "ink", heavy)
  if (tread)
    p.line(
      "Tread",
      spread(28, (i) => {
        const a = (i / 28) * Math.PI * 2
        return lines([
          [cx + Math.cos(a) * radius * 0.88, cy + Math.sin(a) * radius * 0.88],
          [cx + Math.cos(a + 0.08) * radius, cy + Math.sin(a + 0.08) * radius],
        ])
      }),
      fine,
      "paper",
    )
  p.face("Rim", oval(cx, cy, radius * rim), "tone", mid)
  p.face("Hub", oval(cx, cy, radius * 0.36), "paper", mid)
  rivets(
    p,
    Array.from({ length: lugs }, (_, i): Point => {
      const a = (i / lugs) * Math.PI * 2
      return [cx + Math.cos(a) * radius * 0.24, cy + Math.sin(a) * radius * 0.24]
    }),
    radius * 0.04 + 0.4,
  )
  p.fill("Hub cap", oval(cx, cy, radius * 0.1), "shade")
  p.taper("Tyre shine", swell(around(cx, cy, radius * 0.94, radius * 0.94, 200, 250, 8), radius * 0.07), "paper")
}

export function shine(p: Pen, points: readonly Point[], w: number) {
  p.taper("Shine", swell(points, w), "paper")
}

export function spoked(p: Pen, cx: number, cy: number, radius: number, spokes = 28) {
  p.face("Tyre", oval(cx, cy, radius), "ink", heavy)
  p.face("Rim", oval(cx, cy, radius * 0.86), "paper", mid)
  p.line("Rim bed", oval(cx, cy, radius * 0.8), fine)
  p.line(
    "Spokes",
    spread(spokes, (i) => {
      const a = (i / spokes) * Math.PI * 2,
        b = a + (i % 2 ? 0.45 : -0.45)
      return lines([
        [cx + Math.cos(b) * radius * 0.1, cy + Math.sin(b) * radius * 0.1],
        [cx + Math.cos(a) * radius * 0.8, cy + Math.sin(a) * radius * 0.8],
      ])
    }),
    fine * 0.6,
  )
  p.face("Hub", oval(cx, cy, radius * 0.12), "shade", fine)
  p.taper("Tyre shine", swell(around(cx, cy, radius * 0.93, radius * 0.93, 200, 250, 8), radius * 0.06), "paper")
}

export function lattice(p: Pen, a: Point, b: Point, w: number, bays: number) {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1])
  const nx = (-(b[1] - a[1]) / l) * (w / 2),
    ny = ((b[0] - a[0]) / l) * (w / 2)
  const side = (s: number, t: number): Point => {
    const [x, y] = lerp(a, b, t)
    return [x + s * nx, y + s * ny]
  }
  p.line("Lattice chords", lines([side(1, 0), side(1, 1)], [side(-1, 0), side(-1, 1)]), heavy)
  p.line(
    "Lattice",
    spread(
      bays,
      (i) =>
        lines([side(1, i / bays), side(-1, (i + 0.5) / bays), side(1, (i + 1) / bays)]) +
        lines([side(1, i / bays), side(-1, i / bays)]),
    ),
    mid,
  )
}
