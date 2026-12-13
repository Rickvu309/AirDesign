import type { Layer } from "../../../../testing/layers.js"
import { itemsOf, median } from "../../../../testing/measures/marks.js"

const parts = ["component", "words", "icon", "service", "name", "role", "technology", "tile"]

const neighbourBodies = (layers: readonly Layer[]) => {
  const all = itemsOf(layers, "Neighbour")
  const names = new Set(all.map(({ name }) => name))
  const named = all.filter(
    ({ name }) => !parts.some((part) => names.has(name.slice(0, -part.length - 1)) && name.endsWith(` ${part}`)),
  )
  const ids = new Set(named.map(({ id }) => id))
  return named.filter(({ parent }) => parent === undefined || !ids.has(parent))
}

export const systemContext = {
  "system-context-target-width": (layers: readonly Layer[]) => {
    const target = layers.find(({ name }) => name === "System in scope")
    const side = target?.filled === true ? "w" : "h"
    const sizes = neighbourBodies(layers).map(({ box }) => box[side])
    return target === undefined || sizes.length === 0 ? [] : [(target.box[side] / median(sizes)) * 100]
  },
}
