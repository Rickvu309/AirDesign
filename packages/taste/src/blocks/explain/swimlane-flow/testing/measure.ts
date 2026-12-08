import type { Layer } from "../../../../testing/layers.js"

const lanes = (layers: readonly Layer[]) =>
  layers.filter(({ name }) => name.startsWith("Lane: ") && !name.endsWith(" owner") && !name.endsWith(" content"))

export const swimlaneFlow = {
  "swim-lane-name-share": (layers: readonly Layer[]) =>
    lanes(layers).flatMap((lane) => {
      const band = layers.find(({ name }) => name === `${lane.name} owner`)
      return band === undefined ? [] : [(band.box.w / lane.box.w) * 100]
    }),
  "swim-lane-count": (layers: readonly Layer[]) => {
    const found = lanes(layers)
    return found.length === 0 ? [] : [found.length]
  },
}
