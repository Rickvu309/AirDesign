import type { Layer } from "../../../../testing/layers.js"

export const kanban = {
  "kanban-column-count": (layers: readonly Layer[]) => {
    const root = layers.find(({ parent }) => parent === undefined)
    return root === undefined
      ? []
      : [layers.filter(({ parent, name }) => parent === root.id && name.startsWith("State: ")).length]
  },
}
