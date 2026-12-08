import { isText, type Layer } from "../../../../testing/layers.js"
import { median } from "../../../../testing/measures/marks.js"

const named = (layers: readonly Layer[], prefix: string) => layers.filter(({ name }) => name.startsWith(prefix))

export const spectrum = {
  "spectrum-track-weight": (layers: readonly Layer[]) => {
    const band = layers.find(({ name }) => name === "Band")
    const sizes = named(layers, "Position: ").flatMap((position) =>
      layers
        .filter((layer) => layer.parent === position.id && layer.name === "Name" && isText(layer))
        .flatMap((label) => (isText(label) ? [label.fontSize] : [])),
    )
    return band === undefined || sizes.length === 0 ? [] : [band.box.h / median(sizes)]
  },
  "spectrum-spacing-balance": (layers: readonly Layer[]) => {
    const centres = named(layers, "Pin: ")
      .flatMap((pin) => layers.filter((layer) => layer.parent === pin.id))
      .map(({ box }) => box.x + box.w / 2)
      .toSorted((left, right) => left - right)
    const gaps = centres.slice(1).map((centre, at) => centre - centres[at]!)
    return gaps.length === 0 ? [] : [(Math.min(...gaps) / Math.max(...gaps)) * 100]
  },
}
