import type { Layer } from "../../../../testing/layers.js"
import { itemsOf } from "../../../../testing/measures/marks.js"

const tilesOf = (layers: readonly Layer[]) => itemsOf(layers, "Tile").map(({ box }) => box)

export const kpiDashboard = {
  "dash-tile-size-ratio": (layers: readonly Layer[]) => {
    const areas = tilesOf(layers).map(({ w, h }) => w * h)
    return areas.length === 0 ? [] : [Math.max(...areas) / Math.min(...areas)]
  },
  "dash-tile-gap": (layers: readonly Layer[]) => {
    const tiles = tilesOf(layers)
    return tiles.flatMap((left) =>
      tiles
        .filter((right) => right.y === left.y && right.x > left.x)
        .toSorted((a, b) => a.x - b.x)
        .slice(0, 1)
        .map((right) => (right.x - (left.x + left.w)) / left.w),
    )
  },
}
