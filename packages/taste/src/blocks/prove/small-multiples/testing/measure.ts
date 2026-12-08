import type { Layer } from "../../../../testing/layers.js"
import { itemsOf, median } from "../../../../testing/measures/marks.js"

const plotsOf = (layers: readonly Layer[]) => itemsOf(layers, "Panel").map(({ box }) => box)

export const smallMultiples = {
  "sm-panel-count": (layers: readonly Layer[]) => [plotsOf(layers).length],
  "sm-plot-share": (layers: readonly Layer[]) => {
    const plots = plotsOf(layers)
    const shares = plots.flatMap((plot) => {
      const next = plots.filter((other) => other.y === plot.y && other.x > plot.x).toSorted((a, b) => a.x - b.x)[0]
      return next === undefined ? [] : [plot.w / (next.x - plot.x)]
    })
    return shares.length === 0 ? [] : [median(shares)]
  },
}
