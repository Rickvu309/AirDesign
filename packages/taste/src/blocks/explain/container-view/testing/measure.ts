import type { Layer } from "../../../../testing/layers.js"
import { zoneInset } from "../../../../families/rows/testing/zone-inset.js"

function facingGap(one: Layer["box"], two: Layer["box"]): readonly number[] {
  const across = Math.max(one.x, two.x) - Math.min(one.x + one.w, two.x + two.w)
  const down = Math.max(one.y, two.y) - Math.min(one.y + one.h, two.y + two.h)
  return [across, down].filter((gap) => gap > 0)
}

export const containerView = {
  "container-view-part-gap": (layers: readonly Layer[]) => {
    const boxOf = new Map(layers.map(({ id, box }) => [id, box]))
    return layers.flatMap(({ ends }) => {
      if (ends === undefined) return []
      const one = boxOf.get(ends[0])
      const two = boxOf.get(ends[1])
      return one === undefined || two === undefined ? [] : facingGap(one, two)
    })
  },
  "container-view-zone-inset": zoneInset,
}
