import type { Layer } from "../../../../testing/layers.js"
import { itemsOf } from "../../../../testing/measures/marks.js"

const stages = (layers: readonly Layer[]) => {
  const root = layers.find(({ name }) => name === "Logic model")
  return root === undefined ? [] : itemsOf(layers, "Stage").filter(({ parent }) => parent === root.id)
}

export const logicModel = {
  "logic-model-stages": (layers: readonly Layer[]) => [stages(layers).length],
  "logic-model-planned-slots": (layers: readonly Layer[]) => {
    const columns = stages(layers)
    const results = layers.find(({ name }) => name === "Intended results")
    return results === undefined
      ? []
      : [(columns.filter(({ box }) => box.x < results.box.x).length / columns.length) * 100]
  },
}
