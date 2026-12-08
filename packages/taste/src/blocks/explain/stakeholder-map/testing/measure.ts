import type { Layer } from "../../../../testing/layers.js"

const inside = (layers: readonly Layer[]) => {
  const map = layers.find(({ name }) => name === "Stakeholders")
  return layers.filter(({ parent, shape }) => parent === map?.id && shape !== "line")
}

export const stakeholderMap = {
  "stake-count": (layers: readonly Layer[]) => {
    const found = inside(layers).filter(({ name }) => !name.startsWith("Group: "))
    return found.length === 0 ? [] : [found.length]
  },
  "stake-group-count": (layers: readonly Layer[]) => {
    const found = inside(layers).filter(({ name }) => name.startsWith("Group: "))
    return found.length === 0 ? [] : [found.length]
  },
}
