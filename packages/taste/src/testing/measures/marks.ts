import type { Layer } from "../layers.js"

export const itemsOf = <T extends Layer>(layers: readonly T[], role: string): readonly T[] =>
  layers.filter(({ name }) => name.startsWith(`${role}: `))

export function median(values: readonly number[]): number {
  const sorted = values.toSorted((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 1 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2
}

export const spanOf = (boxes: readonly Layer["box"][], start: "x" | "y", size: "w" | "h") => ({
  from: Math.min(...boxes.map((box) => box[start])),
  to: Math.max(...boxes.map((box) => box[start] + box[size])),
})
