import type { ShapeDef, Stroke, Paint, Param, Values } from "../shapes/index.js"

export const range = (min: number, max: number, value: number): Param => ({ kind: "number", min, max, default: value })
export const choice = (...values: string[]): Param => ({ kind: "choice", values, default: values[0]! })
export const wind = range(-1, 1, 0.15)
export const tau = Math.PI * 2
export const series = <T>(n: number, value: (i: number) => T) =>
  Array.from({ length: Math.round(n) }, (_, i) => value(i))
export const run = (n: number, value: (i: number) => string) => series(n, value).join("")
export const patches = (paths: readonly string[], count = 28) =>
  series(Math.ceil(paths.length / count), (i) => paths.slice(i * count, (i + 1) * count).join(""))
export const pt = (x: number, y: number) => String(Math.round(x * 100) / 100) + " " + String(Math.round(y * 100) / 100)

export function stamp(x: number, y: number, angle = 0, w = 1, h = w) {
  const c = Math.cos(angle),
    s = Math.sin(angle)
  return (d: string) =>
    d.replace(/(-?[\d.]{1,7}) (-?[\d.]{1,7})/g, (_, a: string, b: string) =>
      pt(x + w * Number(a) * c - h * Number(b) * s, y + w * Number(a) * s + h * Number(b) * c),
    )
}

export function blade(x: number, y: number, u: number, v: number, width: number, bend = 0) {
  const length = Math.hypot(u, v) || 1
  const mid = (k: number) => pt(x + u / 2 - (v * k) / length, y + v / 2 + (u * k) / length)
  return (
    "M" + pt(x, y) + "Q" + mid(bend - width) + " " + pt(x + u, y + v) + "Q" + mid(bend + width) + " " + pt(x, y) + "Z"
  )
}

export type Brush = {
  random: (min?: number, max?: number) => number
  density: number
  wind: number
  paint: (name: string, d: string | readonly string[], fill?: Paint, line?: number) => void
}
export function nature(
  about: string,
  box: ShapeDef["box"],
  params: ShapeDef["params"],
  draw: (b: Brush, values: Values) => void,
): ShapeDef {
  return {
    about,
    category: "nature",
    box,
    params: { seed: range(0, 99999, 1), density: range(0.5, 1.5, 1), ...params },
    draw: (values) => {
      const strokes: Stroke[] = []
      let state = Math.round(Number(values.seed) * 1000) + 1
      const random = (min = 0, max = 1) => {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0
        return min + ((max - min) * state) / 4294967296
      }
      const paint: Brush["paint"] = (name, d, fill = "ink", line = 0) => {
        for (const part of typeof d === "string" ? [d] : d) {
          if (part) strokes.push({ name, d: part, fill, ...(line ? { stroke: "ink", width: line } : {}) })
        }
      }
      draw({ random, density: Number(values.density), wind: Number(values.wind ?? 0), paint }, values)
      return strokes
    },
  }
}
