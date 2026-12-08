import type { Layer } from "../../../../testing/layers.js"

export const sensitivityTable = {
  "sensitivity-table-stub-share": (layers: readonly Layer[]) => {
    const grid = layers.find(({ name }) => name === "Scenarios")
    const first = layers.find(({ name }) => name.startsWith("Scenario: "))
    return grid === undefined || first === undefined ? [] : [((first.box.x - grid.box.x) / grid.box.w) * 100]
  },
}
