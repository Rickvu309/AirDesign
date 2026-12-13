import type { Layer } from "../../../../testing/layers.js"
import { cardAround } from "../../../../testing/measures/rows-measures.js"

function facingGap(one: Layer["box"], two: Layer["box"]): readonly number[] {
  const across = Math.max(one.x, two.x) - Math.min(one.x + one.w, two.x + two.w)
  const down = Math.max(one.y, two.y) - Math.min(one.y + one.h, two.y + two.h)
  return [across, down].filter((gap) => gap > 0)
}

export const containerView = {
  "container-view-part-gap": (layers: readonly Layer[]) => {
    return layers.flatMap(({ ends }) => {
      if (ends === undefined) return []
      const one = cardAround(layers, ends[0])
      const two = cardAround(layers, ends[1])
      return one === undefined || two === undefined ? [] : facingGap(one.box, two.box)
    })
  },
  "container-view-zone-inset": (layers: readonly Layer[]) =>
    layers.flatMap(({ id, name, box }) => {
      if (!layers.some((each) => each.parent === id && each.name === `${name} tab`)) return []
      const inside = layers.filter(
        (each) => each.parent === id && each.name !== `${name} tab` && each.name !== `${name} job`,
      )
      return inside.length === 0 ? [] : [Math.min(...inside.map((each) => each.box.x)) - box.x]
    }),
}
