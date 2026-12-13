import type { Param, ShapeDef, Stroke } from "../shapes/index.js"

export const range = (min: number, max: number, value: number): Param => ({ kind: "number", min, max, default: value })
export const choice = (...values: string[]): Param => ({ kind: "choice", values, default: values[0]! })
export const material = choice("cotton", "denim", "silk", "leather")
export const length = range(0.65, 1.45, 1)
export const tension = range(0, 1, 0.5)
export const direction = range(-1, 1, 0)
export const seed = range(0, 999, 0)

export function cloth(
  about: string,
  box: ShapeDef["box"],
  params: ShapeDef["params"],
  draw: ShapeDef["draw"],
): ShapeDef {
  return { about, category: "cloth", box, params, draw }
}

export const ink = (name: string, d: string): Stroke => ({ name, d, fill: "ink" })
export const light = (d: string): Stroke => ({ name: "Reflected light", d, fill: "paper" })
export const screen = (d: string, dark = false): Stroke => ({ name: "Fold shadow", d, fill: dark ? "shade" : "tone" })
export const edge = (name: string, d: string, width = 1.65): Stroke => ({
  name,
  d,
  fill: "paper",
  stroke: "ink",
  width,
})
export const pen = (name: string, d: string, width = 0.75): Stroke => ({ name, d, stroke: "ink", width })

const rounded = (n: number) => String(Math.round(n * 100) / 100)
export function bend(d: string, point: (x: number, y: number) => readonly [number, number]) {
  return d.replace(/(-?[\d.]{1,7}) (-?[\d.]{1,7})/g, (_, a: string, b: string) => {
    const [x, y] = point(Number(a), Number(b))
    return rounded(x) + " " + rounded(y)
  })
}

export function repeat(n: number, path: (i: number) => string) {
  return Array.from({ length: n }, (_, i) => path(i)).join("")
}

export const hatch = (x: number, y: number, n: number, run: number, rise: number, gap = 2) =>
  repeat(n, (i) => {
    const a = x + gap * i
    const f = 1 - i / (n + 2)
    return `M${rounded(a)} ${rounded(y)}L${rounded(a + run * f)} ${rounded(y + rise * f)}L${rounded(a + 0.7)} ${rounded(y)}Z`
  })

export function fit(strokes: readonly Stroke[], point: Parameters<typeof bend>[1]) {
  return strokes.map((stroke) => ({ ...stroke, d: bend(stroke.d, point) }))
}
