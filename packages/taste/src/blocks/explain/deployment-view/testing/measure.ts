import type { Layer } from "../../../../testing/layers.js"
import { linkedCards, zonePadding } from "../../../../testing/measures/zone-cards.js"

export const deploymentView = {
  "deployment-view-element-gap": (layers: readonly Layer[]) =>
    linkedCards(layers).map(([from, to]) =>
      Math.max(to.box.x - from.box.x - from.box.w, from.box.x - to.box.x - to.box.w),
    ),
  "deployment-view-zone-padding": zonePadding,
  "deployment-view-poster-zone-padding": zonePadding,
}
