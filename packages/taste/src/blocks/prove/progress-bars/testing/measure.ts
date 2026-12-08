import { isText, type Layer } from "../../../../testing/layers.js"
import { itemsOf } from "../../../../testing/measures/marks.js"

const slideWidth = 1920
const percent = 100

const tracks = (layers: readonly Layer[]) => {
  const values = itemsOf(layers, "Value").filter(isText)
  return itemsOf(layers, "Bar").flatMap((bar) => {
    const value = values.find(({ name }) => name === bar.name.replace("Bar", "Value"))
    return value === undefined ? [] : [{ bar, value }]
  })
}

export const progressBars = {
  "prog-thickness": (layers: readonly Layer[]) => tracks(layers).map(({ bar, value }) => bar.box.h / value.fontSize),
  "prog-length": (layers: readonly Layer[]) => tracks(layers).map(({ bar }) => (bar.box.w / slideWidth) * percent),
}
