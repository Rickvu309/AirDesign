import { isText, type Layer, type TextLayer } from "../../../../testing/layers.js"
import { itemsOf } from "../../../../testing/measures/marks.js"

const under = (layers: readonly Layer[], parent: string): readonly TextLayer[] => {
  const frame = layers.find(({ name }) => name === parent)
  return frame === undefined
    ? []
    : layers.filter((layer): layer is TextLayer => layer.parent === frame.id && isText(layer))
}

const chevrons = (layers: readonly Layer[]) => under(layers, "Band")

const activities = (layers: readonly Layer[]) =>
  itemsOf(layers, "Activities").filter((layer): layer is TextLayer => isText(layer))

export const phases = {
  "phases-chevron-aspect": (layers: readonly Layer[]) => {
    const boxes = chevrons(layers).map(({ box }) => box)
    if (boxes.length === 0) return []
    const widest = boxes.reduce((most, box) => (box.w > most.w ? box : most))
    return [widest.w / widest.h]
  },
  "phases-width-ratio": (layers: readonly Layer[]) => {
    const widths = chevrons(layers).map(({ box }) => box.w)
    return widths.length === 0 ? [] : [Math.min(...widths) / Math.max(...widths)]
  },
  "phases-activity-to-label": (layers: readonly Layer[]) => {
    const names = chevrons(layers)
    return activities(layers).flatMap(({ fontSize }, at) => {
      const name = names[at]
      return name === undefined ? [] : [fontSize / name.fontSize]
    })
  },
}
