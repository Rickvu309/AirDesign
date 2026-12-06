import type { Layer } from "../layers.js"
import { linkedCards, zonePadding } from "./zone-cards.js"

export const deploymentView = {
  "deployment-view-element-gap": (layers: readonly Layer[]) =>
    linkedCards(layers).map(([from, to]) =>
      Math.max(to.box.x - from.box.x - from.box.w, from.box.x - to.box.x - to.box.w),
    ),
  "deployment-view-zone-padding": zonePadding,
}
