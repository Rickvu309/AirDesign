import type { Layer } from "../../../../testing/layers.js"

const rings = (layers: readonly Layer[]) =>
  layers.filter(({ name }) => name.startsWith("Ring: ")).toSorted((one, two) => two.box.w - one.box.w)

export const concentricCircles = {
  "conc-ring-step": (layers: readonly Layer[]) => {
    const found = rings(layers)
    return found.slice(1).map((ring, at) => ring.box.w / found[at]!.box.w)
  },
  "conc-ring-count": (layers: readonly Layer[]) => {
    const found = rings(layers)
    return found.length === 0 ? [] : [found.length]
  },
}
