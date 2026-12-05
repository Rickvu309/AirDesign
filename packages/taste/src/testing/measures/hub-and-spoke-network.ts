import type { Layer } from "../layers.js"
import { linkedCards, zonePadding } from "./zone-cards.js"

export const hubAndSpokeNetwork = {
  "hub-and-spoke-network-link-gap": (layers: readonly Layer[]) =>
    linkedCards(layers).map(([from, to]) =>
      Math.max(to.box.x - from.box.x - from.box.w, from.box.x - to.box.x - to.box.w),
    ),
  "hub-and-spoke-network-zone-padding": zonePadding,
}
