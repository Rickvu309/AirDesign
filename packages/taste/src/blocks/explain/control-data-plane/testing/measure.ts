import { isText, type Layer } from "../../../../testing/layers.js"
import { linkedCards, zoneBoxes } from "../../../../testing/measures/zone-cards.js"

export const controlDataPlane = {
  "control-data-plane-element-name-size": (layers: readonly Layer[], slide: { readonly h: number }) => {
    const cards = new Set(linkedCards(layers).flatMap(([from, to]) => [from.id, to.id]))
    return layers.flatMap((layer) =>
      isText(layer) && (cards.has(layer.id) || (layer.parent !== undefined && cards.has(layer.parent)))
        ? [(layer.fontSize * 1080) / slide.h]
        : [],
    )
  },
  "control-data-plane-element-gap": (layers: readonly Layer[]) =>
    linkedCards(layers).map(([from, to]) =>
      Math.max(
        to.box.x - from.box.x - from.box.w,
        from.box.x - to.box.x - to.box.w,
        to.box.y - from.box.y - from.box.h,
        from.box.y - to.box.y - to.box.h,
      ),
    ),
  "control-data-plane-zone-padding": (layers: readonly Layer[]) => {
    const cards = [...new Set(linkedCards(layers).flat())].map(({ box }) => box)
    return zoneBoxes(layers).flatMap((zone) => {
      const held = cards.filter(
        ({ x, y, w, h }) => x >= zone.x && y >= zone.y && x + w <= zone.x + zone.w && y + h <= zone.y + zone.h,
      )
      if (held.length === 0) return []
      return [
        Math.min(...held.map(({ x }) => x - zone.x)),
        Math.min(...held.map(({ x, w }) => zone.x + zone.w - x - w)),
      ]
    })
  },
}
