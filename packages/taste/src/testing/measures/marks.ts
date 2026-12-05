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

export const commonest = (values: readonly number[]): number | undefined => {
  const counts = new Map<number, number>()
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1)
  return [...counts.entries()].toSorted((one, two) => two[1] - one[1])[0]?.[0]
}

export function headerCells(layers: readonly Layer[]) {
  const root = layers.find(({ parent }) => parent === undefined)
  const header = layers.find(({ parent, name }) => root !== undefined && parent === root.id && name === "Header")
  return header === undefined
    ? []
    : layers.filter(({ parent }) => parent === header.id).map(({ name, box }) => ({ name, box }))
}
