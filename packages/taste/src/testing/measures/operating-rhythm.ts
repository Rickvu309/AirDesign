import type { Layer } from "../layers.js"

export const operatingRhythm = {
  "operating-rhythm-cadence-count": (layers: readonly Layer[]) => {
    const root = layers.find(({ parent }) => parent === undefined)
    return root === undefined
      ? []
      : [layers.filter(({ parent, name }) => parent === root.id && name.startsWith("Cadence: ")).length]
  },
}
