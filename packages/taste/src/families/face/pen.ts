import type { Param, ShapeDef, Stroke, Paint } from "../shapes/index.js"
import { faceArt } from "../manga/index.js"

export const choice = (values: readonly string[]): Param => ({ kind: "choice", values, default: values[0]! })
export const range = (min: number, max: number, initial: number): Param => ({
  kind: "number",
  min,
  max,
  default: initial,
})
export const toggle = (initial = true): Param => ({ kind: "flag", default: initial })
export const part = (
  about: string,
  box: ShapeDef["box"],
  params: ShapeDef["params"],
  draw: ShapeDef["draw"],
): ShapeDef => ({ about, box, category: "face", params, draw })
export const wash = (name: string, d: string, fill: Paint = "ink"): Stroke => ({ name, d, fill })
export const pen = (name: string, d: string, width = 2, fill?: Paint): Stroke => ({
  name,
  d,
  width,
  stroke: "ink",
  ...(fill ? { fill } : {}),
})
export function resize(strokes: readonly Stroke[], scale: number, cx = 0, cy = 0, wide = 1, tall = 1) {
  return strokes
    .filter((s) => s.d)
    .map((s): Stroke => ({
      ...s,
      d: faceArt.warp(s.d, (x, y) => [(x - cx) * scale * wide, (y - cy) * scale * tall]),
      ...(s.width === undefined ? {} : { width: s.width * scale }),
    }))
}
