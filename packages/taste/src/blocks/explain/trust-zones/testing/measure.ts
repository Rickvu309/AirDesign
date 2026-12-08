import { isText, type Layer } from "../../../../testing/layers.js"
import { linkedCards, zoneBoxes, zonePadding } from "../../../../testing/measures/zone-cards.js"

export const trustZones = {
  "trust-zones-element-name-size": (layers: readonly Layer[], slide: { readonly h: number }) => {
    const cards = new Set(linkedCards(layers).flatMap(([from, to]) => [from.id, to.id]))
    return layers.flatMap((layer) =>
      isText(layer) && (cards.has(layer.id) || (layer.parent !== undefined && cards.has(layer.parent)))
        ? [(layer.fontSize * 1080) / slide.h]
        : [],
    )
  },
  "trust-zones-link-gap": (layers: readonly Layer[]) => {
    const zones = zoneBoxes(layers)
    const zoneOf = ({ box }: Layer) => zones.findIndex((zone) => zone.x <= box.x && box.x + box.w <= zone.x + zone.w)
    return linkedCards(layers).flatMap(([from, to]) =>
      zoneOf(from) === zoneOf(to)
        ? []
        : [Math.max(to.box.x - from.box.x - from.box.w, from.box.x - to.box.x - to.box.w)],
    )
  },
  "trust-zones-zone-padding": zonePadding,
}
