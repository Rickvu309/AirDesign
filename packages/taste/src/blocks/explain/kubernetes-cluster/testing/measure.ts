import type { Layer } from "../../../../testing/layers.js"
import { linkedCards, zoneInsets } from "../../../../testing/measures/zone-cards.js"

export const kubernetesCluster = {
  "kubernetes-cluster-element-gap": (layers: readonly Layer[]) =>
    linkedCards(layers).map(([from, to]) =>
      Math.max(to.box.x - from.box.x - from.box.w, from.box.x - to.box.x - to.box.w),
    ),
  "kubernetes-cluster-zone-padding": zoneInsets,
}
