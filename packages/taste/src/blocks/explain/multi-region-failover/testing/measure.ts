import { isText, type Layer } from "../../../../testing/layers.js"
import { linkedCards, posterInsets } from "../../../../testing/measures/zone-cards.js"

export const multiRegionFailover = {
  "multi-region-failover-element-name-size": (layers: readonly Layer[], slide: { readonly h: number }) => {
    const cards = new Set(linkedCards(layers).flatMap(([from, to]) => [from.id, to.id]))
    return layers.flatMap((layer) =>
      isText(layer) && (cards.has(layer.id) || (layer.parent !== undefined && cards.has(layer.parent)))
        ? [(layer.fontSize * 1080) / slide.h]
        : [],
    )
  },
  "multi-region-failover-zone-padding": posterInsets,
}
