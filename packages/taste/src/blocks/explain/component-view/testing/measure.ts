import { isText, type Layer } from "../../../../testing/layers.js"
import { cardAround, cardsIn, zoneInsets, zonesOf } from "../../../../testing/measures/rows-measures.js"

export const componentView = {
  "component-view-part-gap": (layers: readonly Layer[]) => {
    const inside = new Set(zonesOf(layers).flatMap((zone) => cardsIn(layers, zone).map(({ id }) => id)))
    const size = (card: Layer) =>
      layers.find((layer) => layer.name === card.name.replace(/ card$/, " name") && isText(layer))?.fontSize
    return layers.flatMap(({ ends }) => {
      if (ends === undefined) return []
      const one = cardAround(layers, ends[0])
      const two = cardAround(layers, ends[1])
      if (one === undefined || two === undefined || inside.has(one.id) === inside.has(two.id)) return []
      const em = size(inside.has(one.id) ? one : two)
      if (em === undefined) return []
      const across = Math.max(one.box.x, two.box.x) - Math.min(one.box.x + one.box.w, two.box.x + two.box.w)
      const down = Math.max(one.box.y, two.box.y) - Math.min(one.box.y + one.box.h, two.box.y + two.box.h)
      return down > 0 && across < 0 ? [down / em] : []
    })
  },
  "component-view-zone-inset": zoneInsets,
}
