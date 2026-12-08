import type { Layer } from "../../../../testing/layers.js"
import { linkedCards, posterInsets } from "../../../../testing/measures/zone-cards.js"

const said = (layers: readonly Layer[]) =>
  new Set(
    layers
      .filter(({ ends, chars }) => ends !== undefined && chars !== undefined && /\s/u.test(chars.trim()))
      .map(({ ends }) => ends!.join()),
  )

export const highAvailability = {
  "high-availability-link-gap": (layers: readonly Layer[]) => {
    const labelled = said(layers)
    return linkedCards(layers).flatMap(([from, to]) => {
      if (labelled.has([from.id, to.id].join())) return []
      const across = Math.max(to.box.x - from.box.x - from.box.w, from.box.x - to.box.x - to.box.w)
      const down = Math.max(to.box.y - from.box.y - from.box.h, from.box.y - to.box.y - to.box.h)
      return [across > 0 ? across : down]
    })
  },
  "high-availability-zone-padding": posterInsets,
}
