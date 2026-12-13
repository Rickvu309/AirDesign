import type { Paint, ShapeDef, Stroke, Values } from "../shapes/index.js"

export const choice = (first: string, ...others: string[]) =>
  ({ kind: "choice", values: [first, ...others], default: first }) as const
export const flag = (on = true) => ({ kind: "flag", default: on }) as const
export const range = (min: number, initial: number, max: number) =>
  ({ kind: "number", min, max, default: initial }) as const
export const seed = range(0, 13, 9999)
export const angle = range(-55, 0, 55)
export const row = (count: number, path: (i: number) => string) =>
  Array.from({ length: count }, (_, i) => path(i)).join("")
export const rect = (x: number, y: number, w: number, h: number) =>
  `M${x} ${y}L${x + w} ${y}L${x + w} ${y + h}L${x} ${y + h}Z`
export function oval(x: number, y: number, r: number, h = r) {
  const a = r * 0.5523,
    b = h * 0.5523
  return `M${x - r} ${y}C${x - r} ${y - b} ${x - a} ${y - h} ${x} ${y - h}C${x + a} ${y - h} ${x + r} ${y - b} ${x + r} ${y}C${x + r} ${y + b} ${x + a} ${y + h} ${x} ${y + h}C${x - a} ${y + h} ${x - r} ${y + b} ${x - r} ${y}Z`
}
const round = (n: number) => Math.round(n * 100) / 100
export type Pen = ReturnType<typeof pen>
function pen(
  add: (s: Stroke) => void,
  project: (x: number, y: number) => string,
  worn: boolean,
  random: () => number,
  x = 0,
  y = 0,
  sx = 1,
  sy = 1,
) {
  const path = (d: string) =>
    d.replace(/(-?[\d.]{1,24}(?:e-\d{1,3})?) (-?[\d.]{1,24}(?:e-\d{1,3})?)/g, (_, a: string, b: string) =>
      project(x + Number(a) * sx, y + Number(b) * sy),
    )
  const width = (n: number) => round(n * Math.abs(sy))
  function fill(name: string, d: string, fill: Paint = "ink") {
    add({ name, d: path(d), fill })
  }
  function line(name: string, d: string, n = 0.65, stroke: Paint = "ink") {
    add({ name, d: path(d), stroke, width: width(n) })
  }
  function face(name: string, d: string, fill: Paint = "paper", n = 1.55) {
    const outline = path(d)
    if (fill === "shade" || fill === "tone") {
      add({ name, d: outline, fill: "paper" })
      add({ name, d: outline, fill })
      add({ name, d: outline, stroke: "ink", width: width(n) })
    } else add({ name, d: outline, fill, stroke: "ink", width: width(n) })
  }
  function at(a: number, b: number, scale = 1, height = Math.abs(scale)): Pen {
    return pen(add, project, worn, random, x + a * sx, y + b * sy, sx * scale, sy * height)
  }
  function chips(a: number, b: number, scale = 1) {
    if (worn)
      at(a, b, scale).fill("Chipped edge", "M0 0L5 1L4 2L11 0L6 3L2 3ZM2 4L5 4L2 5ZM12 1L16 0L13 2ZM7 5L8 4L9 5Z")
  }
  return { fill, line, face, at, worn, random, chips }
}

export function city(
  about: string,
  w: number,
  h: number,
  params: ShapeDef["params"],
  draw: (p: Pen, v: Values) => void,
): ShapeDef {
  return {
    about,
    category: "city",
    box: [w, h],
    params: { ...params, worn: flag(false) },
    draw(v) {
      const strokes: Stroke[] = []
      let state = Number(v.seed ?? 0)
      const random = () => {
        state = (Math.imul(1664525, state) + 1013904223) >>> 0
        return state / 4294967296
      }
      const yaw = (Number(v.angle ?? 0) * Math.PI) / 180
      const run = Math.cos(yaw)
      const rise = 0.18 * Math.sin(yaw)
      const scale = h / (h + w * Math.abs(rise))
      function project(a: number, b: number) {
        const x = a - w / 2
        return `${round(scale * x * run)} ${round(scale * (b - h / 2 + rise * x))}`
      }
      draw(
        pen((s) => strokes.push(s), project, Boolean(v.worn), random),
        v,
      )
      return strokes
    },
  }
}
