import type { Layer } from "../../../../testing/layers.js"

export const thirtySixtyNinety = {
  "30-60-90-windows": (layers: readonly Layer[]) => {
    const root = layers.find(({ parent }) => parent === undefined)
    return root === undefined
      ? []
      : [layers.filter(({ parent, name }) => parent === root.id && name.startsWith("Window: ")).length]
  },
}
