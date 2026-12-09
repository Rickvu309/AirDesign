import type { Layer } from "../../../../testing/layers.js"

export const figure = {
  "figure-solids": (layers: readonly Layer[]) => {
    const parts = new Set(
      layers.filter(({ name }) => name.endsWith(" edge")).map(({ name }) => name.replace(/( piece \d+)? edge$/, "")),
    )
    return parts.size === 0 ? [] : [parts.size]
  },
}
