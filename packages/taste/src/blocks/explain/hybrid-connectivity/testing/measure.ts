import { type Layer } from "../../../../testing/layers.js"
import { cardNames, linkedCards, zoneBoxes, zonePadding } from "../../../../testing/measures/zone-cards.js"

type Box = Layer["box"]

const holds = (outer: Box, inner: Box) =>
  outer.x <= inner.x &&
  outer.y <= inner.y &&
  outer.x + outer.w >= inner.x + inner.w &&
  outer.y + outer.h >= inner.y + inner.h

export const hybridConnectivity = {
  "hybrid-connectivity-element-name-size": (layers: readonly Layer[], slide: { readonly h: number }) =>
    cardNames(layers).flatMap((layer) => (layer.fontSize === undefined ? [] : [(layer.fontSize * 1080) / slide.h])),
  "hybrid-connectivity-link-gap": (layers: readonly Layer[]) => {
    const zones = zoneBoxes(layers)
    const outermost = (box: Box) =>
      zones.filter((zone) => holds(zone, box)).toSorted((one, two) => two.w * two.h - one.w * one.h)[0]
    return linkedCards(layers).flatMap(([from, to]) => {
      const [outer, other] = [outermost(from.box), outermost(to.box)]
      if (outer === undefined || other === undefined || outer === other) return []
      return [Math.max(to.box.x - from.box.x - from.box.w, from.box.x - to.box.x - to.box.w)]
    })
  },
  "hybrid-connectivity-zone-padding": zonePadding,
}
