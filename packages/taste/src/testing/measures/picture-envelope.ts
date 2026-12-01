import type { Layer } from "../layers.js"

export function envelope(layers: readonly Layer[]) {
  const boxes = layers.map(({ box }) => box)
  if (boxes.length === 0) return []
  const w = Math.max(...boxes.map(({ x, w }) => x + w)) - Math.min(...boxes.map(({ x }) => x))
  const h = Math.max(...boxes.map(({ y, h }) => y + h)) - Math.min(...boxes.map(({ y }) => y))
  return [w / h]
}
