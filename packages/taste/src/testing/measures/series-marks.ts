import type { Layer } from "../layers.js"
import { spanOf } from "./marks.js"

export const seriesMarks = (layers: readonly Layer[]) =>
  layers.filter(({ name }) => /^(Segment|Reference): /.test(name))

export function categoryMarks(marks: readonly Layer[], labels: readonly Layer[]) {
  const groups = new Map<string, Layer["box"][]>()
  for (const label of labels) {
    const suffix = ` in ${label.name.slice("Name: ".length)}`
    const matches = marks
      .filter(({ name, parent }) => parent === label.parent && name.endsWith(suffix))
      .map(({ box }) => box)
    if (matches.length > 0) groups.set(label.name, matches)
  }
  return groups
}

export function categoryBoxes(marks: readonly Layer[], labels: readonly Layer[]) {
  const boxes = new Map<string, Layer["box"]>()
  for (const [name, matches] of categoryMarks(marks, labels)) {
    const x = spanOf(matches, "x", "w")
    const y = spanOf(matches, "y", "h")
    boxes.set(name, { x: x.from, y: y.from, w: x.to - x.from, h: y.to - y.from })
  }
  return boxes
}
