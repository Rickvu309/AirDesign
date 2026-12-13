import type { ShapeDef } from "../shapes/index.js"

export const range = (min: number, max: number, value: number) => ({
  kind: "number" as const,
  min,
  max,
  default: value,
})
export type Noise = () => number
export function technique<K extends string>(
  name: string,
  about: string,
  height: number,
  params: Record<K, ReturnType<typeof range>>,
  paint: (values: Record<K, number>, random: Noise) => string[],
  fill: "ink" | "paper" = "ink",
): ShapeDef {
  return {
    about,
    category: "ink",
    box: [100, height],
    params: { ...params, seed: range(0, 99999, 7) },
    draw(values) {
      let state = Number(values.seed) * 65537
      const random = () => {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0
        return state / 4294967296
      }
      const paths = paint(values as Record<K, number>, random).flatMap((d) => d.split(/(?=M)/))
      const strokes = []
      for (let i = 0; i < paths.length; i += 12) strokes.push({ name, d: paths.slice(i, i + 12).join(""), fill })
      return strokes
    },
  }
}

export const rows = (n: number, draw: (t: number, i: number) => string) =>
  Array.from({ length: Math.round(n) }, (_, i) => draw(i / Math.max(1, Math.round(n) - 1), i))
const r = (v: number) => String(Math.round(v * 100) / 100)
export const pt = (x: number, y: number) => r(x) + " " + r(y)

export function flick(x: number, y: number, u: number, v: number, width: number, bow = 0, root = 0) {
  const dx = u - x,
    dy = v - y,
    length = Math.hypot(dx, dy) || 1
  const p = (t: number, k: number) => pt(x + t * dx - (k * dy) / length, y + t * dy + (k * dx) / length)
  const a = width * 0.95,
    b = width * 0.34
  return (
    "M" +
    p(0, -root / 2) +
    "C" +
    p(0.2, bow - a) +
    " " +
    p(0.66, bow - b) +
    " " +
    pt(u, v) +
    "C" +
    p(0.66, bow + b) +
    " " +
    p(0.2, bow + a) +
    " " +
    p(0, root / 2) +
    "Z"
  )
}

export function dab(x: number, y: number, w: number, h = w, slant = 0) {
  const p = (a: number, b: number) => pt(x + w * a + slant * b, y + b * h)
  return (
    "M" +
    p(0, -1) +
    "C" +
    p(1.28, -1.1) +
    " " +
    p(1.36, 0.81) +
    " " +
    p(0.11, 1) +
    "C" +
    p(-1.33, 1.14) +
    " " +
    p(-1.26, -0.81) +
    " " +
    p(0, -1) +
    "Z"
  )
}
