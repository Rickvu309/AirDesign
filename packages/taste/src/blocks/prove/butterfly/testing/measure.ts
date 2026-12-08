import type { Layer } from "../../../../testing/layers.js"
import { median } from "../../../../testing/measures/marks.js"

const halvesOf = (layers: readonly Layer[], side: "Left" | "Right") =>
  layers.filter(({ name }) => name.startsWith(`${side}: `))

export const butterfly = {
  "bfly-bar-share": (layers: readonly Layer[]) =>
    (["Left", "Right"] as const).flatMap((side) => {
      const halves = halvesOf(layers, side)
      const bars = layers.filter(({ name, parent }) => name === "Bar" && halves.some(({ id }) => id === parent))
      const tops = bars.map(({ box }) => box.y).toSorted((a, b) => a - b)
      const pitches = tops.slice(1).map((top, at) => top - tops[at]!)
      return pitches.length === 0 ? [] : [median(bars.map(({ box }) => box.h)) / median(pitches)]
    }),
}
