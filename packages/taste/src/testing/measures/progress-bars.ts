import { isText, type Layer } from "../layers.js"
import { numbered } from "./marks.js"

const slideWidth = 1920
const percent = 100

const tracks = (layers: readonly Layer[]) => {
  const values = numbered(layers, "Value").filter(isText)
  return numbered(layers, "Bar").flatMap((bar) => {
    const value = values.find(({ name }) => name === bar.name.replace("Bar", "Value"))
    return value === undefined ? [] : [{ bar, value }]
  })
}

export const progressBars = {
  "prog-thickness": (layers: readonly Layer[]) => tracks(layers).map(({ bar, value }) => bar.box.h / value.fontSize),
  "prog-length": (layers: readonly Layer[]) => tracks(layers).map(({ bar }) => (bar.box.w / slideWidth) * percent),
}
