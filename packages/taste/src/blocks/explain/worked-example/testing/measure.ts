import { isText, type Layer } from "../../../../testing/layers.js"
import { median } from "../../../../testing/measures/marks.js"

export const workedExample = {
  "worked-example-work-row-pitch": (layers: readonly Layer[]) => {
    const rows = layers.filter(({ name }) => name.startsWith("Work step: "))
    const sizes = layers
      .filter(isText)
      .filter(({ name }) => name === "Work equation")
      .map(({ fontSize }) => fontSize)
    const centers = rows.map(({ box: { y, h } }) => y + h / 2)
    const pitches = centers.slice(1).map((center, at) => center - centers[at]!)
    return pitches.length === 0 || sizes.length === 0 ? [] : [median(pitches) / median(sizes)]
  },
}
