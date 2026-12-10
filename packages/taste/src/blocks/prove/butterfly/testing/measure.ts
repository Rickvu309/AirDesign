import type { Layer } from "../../../../testing/layers.js"
import { median } from "../../../../testing/measures/marks.js"

const groupOf = (name: string) => name.split(": ")[1] ?? ""

export const butterfly = {
  "bfly-bar-share": (layers: readonly Layer[]) => {
    const bars = layers.filter(({ name }) => name.startsWith("Bar: "))
    return [...new Set(bars.map(({ name }) => groupOf(name)))].flatMap((group) => {
      const own = bars.filter(({ name }) => groupOf(name) === group)
      const tops = own.map(({ box }) => box.y).toSorted((a, b) => a - b)
      const pitches = tops.slice(1).map((top, at) => top - tops[at]!)
      return pitches.length === 0 ? [] : [median(own.map(({ box }) => box.h)) / median(pitches)]
    })
  },
}
