import type { Layer } from "../../../../testing/layers.js"

const lines = ["Line of interaction", "Line of visibility", "Line of internal interaction"]

export const serviceBlueprint = {
  "blueprint-step-count": (layers: readonly Layer[]) => {
    const steps = layers.filter(({ name }) => name.startsWith("Customer actions: ")).length
    return steps === 0 ? [] : [steps]
  },
  "blueprint-line-count": (layers: readonly Layer[]) => [layers.filter(({ name }) => lines.includes(name)).length],
}
