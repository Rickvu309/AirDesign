import type { Layer } from "../../../../testing/layers.js"
import { linkedCards, zonePadding } from "../../../../testing/measures/zone-cards.js"

export const hubAndSpokeNetwork = {
  "hub-and-spoke-network-link-gap": (layers: readonly Layer[]) =>
    linkedCards(layers).map(([from, to]) => {
      const across = Math.max(to.box.x - from.box.x - from.box.w, from.box.x - to.box.x - to.box.w)
      return across >= 0 ? across : Math.max(to.box.y - from.box.y - from.box.h, from.box.y - to.box.y - to.box.h)
    }),
  "hub-and-spoke-network-zone-padding": zonePadding,
}
