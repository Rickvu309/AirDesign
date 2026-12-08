import { isText, type Layer } from "../../../../testing/layers.js"

const categories = (layers: readonly Layer[]) => layers.filter(({ name }) => name.startsWith("Category: "))

export const fishbone = {
  "fish-category-count": (layers: readonly Layer[]) => {
    const found = categories(layers)
    return found.length === 0 ? [] : [found.length]
  },
  "fish-causes-per-category": (layers: readonly Layer[]) =>
    layers
      .filter(({ name }) => name.startsWith("Causes: "))
      .map((list) => layers.filter((layer) => layer.parent === list.id && isText(layer)).length),
}
