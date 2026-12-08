import type { Layer } from "../../../../testing/layers.js"
import { itemsOf } from "../../../../testing/measures/marks.js"

const near = 1

export const treemap = {
  "tm-box-elongation": (layers: readonly Layer[]) => {
    const tiles = itemsOf(layers, "Tile").map(({ box }) => Math.max(box.w / box.h, box.h / box.w))
    return tiles.length === 0 ? [] : [Math.max(...tiles)]
  },
  "tm-gap-share": (layers: readonly Layer[]) => {
    const plot = layers.find(({ name }) => name === "Plot")
    const tiles = itemsOf(layers, "Tile").map(({ box }) => box)
    if (plot === undefined) return []
    return tiles.flatMap((left) =>
      tiles
        .filter(
          (right) =>
            right.x > left.x + left.w - near &&
            right.y < left.y + left.h &&
            right.y + right.h > left.y &&
            right.x - (left.x + left.w) < plot.box.w / 20,
        )
        .map((right) => (right.x - (left.x + left.w)) / plot.box.w),
    )
  },
}
