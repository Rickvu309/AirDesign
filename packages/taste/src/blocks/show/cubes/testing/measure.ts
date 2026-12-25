import type { Layer } from "../../../../testing/layers.js"
import { spanOf } from "../../../../testing/measures/marks.js"

const percent = 100

export const cubes = {
  "cubes-fill": (layers: readonly Layer[]) => {
    const frame = layers.find(({ name }) => name === "Cubes")
    const drawn = layers.filter(({ parent, name }) => parent === frame?.id && /^(?:Shadow|Cubes \d)/.test(name))
    if (frame === undefined || drawn.length === 0) return []
    const { from, to } = spanOf(
      drawn.map(({ box }) => box),
      "y",
      "h",
    )
    return [(percent * (to - from)) / frame.box.h]
  },
}
