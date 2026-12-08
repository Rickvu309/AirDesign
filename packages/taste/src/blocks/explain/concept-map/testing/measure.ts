import type { Layer } from "../../../../testing/layers.js"

function graph(layers: readonly Layer[]) {
  const root = layers.find(({ name }) => name === "Concepts")?.id
  const placed = layers.filter(({ parent }) => parent === root)
  const groups = new Set(placed.filter(({ name }) => name.endsWith(" with example")).map(({ id }) => id))
  const concepts = [
    ...placed.filter(({ shape }) => shape === "rect"),
    ...layers.filter(({ parent, name }) => parent !== undefined && groups.has(parent) && !name.endsWith(" example")),
  ]
  return { concepts, lines: placed.filter(({ shape }) => shape === "line") }
}

export const conceptMap = {
  "concept-map-concepts": (layers: readonly Layer[]) => [graph(layers).concepts.length],
  "concept-map-aspect": (layers: readonly Layer[]) => {
    const { concepts, lines } = graph(layers)
    const boxes = [...concepts, ...lines].map(({ box }) => box)
    if (boxes.length === 0) return []
    const w = Math.max(...boxes.map(({ x, w }) => x + w)) - Math.min(...boxes.map(({ x }) => x))
    const h = Math.max(...boxes.map(({ y, h }) => y + h)) - Math.min(...boxes.map(({ y }) => y))
    return [(100 * h) / w]
  },
  "concept-map-labelled-links": (layers: readonly Layer[]) => {
    const { lines } = graph(layers)
    return lines.length === 0 ? [] : [(100 * lines.filter(({ chars }) => chars?.trim()).length) / lines.length]
  },
}
