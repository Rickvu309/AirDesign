import type { Layer } from "../layers.js"

export const numbered = <T extends Layer>(layers: readonly T[], prefix: string): readonly T[] =>
  layers.filter(({ name }) => new RegExp(`^${prefix} [0-9]+$`).test(name))

export function median(values: readonly number[]): number {
  const sorted = values.toSorted((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 1 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2
}

export const spanOf = (boxes: readonly Layer["box"][], start: "x" | "y", size: "w" | "h") => ({
  from: Math.min(...boxes.map((box) => box[start])),
  to: Math.max(...boxes.map((box) => box[start] + box[size])),
})
