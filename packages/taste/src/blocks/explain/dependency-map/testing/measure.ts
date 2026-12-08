import type { Layer } from "../../../../testing/layers.js"

const linksOf = (layers: readonly Layer[]) => layers.filter(({ shape }) => shape === "line")

export const dependencyMap = {
  "dependency-map-nodes": (layers: readonly Layer[]) => {
    const root = layers.find(({ name }) => name === "Dependencies")?.id
    const drawn = layers.filter(({ parent }) => parent === root)
    const holders = new Set(drawn.filter(({ shape }) => shape === undefined).map(({ id }) => id))
    const parts = new Set(
      layers.filter(({ parent, name }) => parent && holders.has(parent) && name.endsWith(" parts")).map(({ id }) => id),
    )
    return [
      drawn.filter(({ shape }) => shape !== "line").length +
        layers.filter(({ parent }) => parent && parts.has(parent)).length,
    ]
  },
  "dependency-map-links": (layers: readonly Layer[]) => [linksOf(layers).length],
  "dependency-map-arrowed-links": (layers: readonly Layer[]) => {
    const lines = linksOf(layers)
    return lines.length === 0 ? [] : [(100 * lines.filter(({ hasArrowhead }) => hasArrowhead).length) / lines.length]
  },
}
