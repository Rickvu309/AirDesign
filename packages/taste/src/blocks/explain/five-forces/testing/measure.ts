import type { Layer } from "../../../../testing/layers.js"

const forces = ["Threat of new entrants", "Supplier power", "Industry rivalry", "Buyer power", "Threat of substitutes"]

export const fiveForces = {
  "five-forces-force-count": (layers: readonly Layer[]) => [
    new Set(layers.filter(({ name }) => forces.includes(name)).map(({ name }) => name)).size,
  ],
  "five-forces-pressure-links": (layers: readonly Layer[]) => [
    layers.filter(({ name, shape }) => name.startsWith("Pressure from ") && shape === "line").length,
  ],
  "five-forces-axis-offset": (layers: readonly Layer[]) => {
    const [top, left, center, right, bottom] = forces.map((force) => layers.find(({ name }) => name === force)?.box)
    if (top === undefined || left === undefined || center === undefined || right === undefined || bottom === undefined)
      return []
    const x = ({ x, w }: Layer["box"]) => x + w / 2
    const y = ({ y, h }: Layer["box"]) => y + h / 2
    return [
      Math.max(
        Math.abs(x(top) - x(center)),
        Math.abs(x(bottom) - x(center)),
        Math.abs(y(left) - y(center)),
        Math.abs(y(right) - y(center)),
      ),
    ]
  },
}
