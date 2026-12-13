import { isText, type Layer } from "../../../../testing/layers.js"
import { commonest } from "../../../../testing/measures/marks.js"
import { cardNames, linkedCards } from "../../../../testing/measures/zone-cards.js"

export const architecture = {
  "architecture-element-name-size": (layers: readonly Layer[], slide: { readonly h: number }) => {
    const size = commonest(cardNames(layers).flatMap((layer) => (isText(layer) ? [layer.fontSize] : [])))
    return size === undefined ? [] : [(size * 1080) / slide.h]
  },
  "architecture-link-gap": (layers: readonly Layer[]) => {
    const size = commonest(cardNames(layers).flatMap((layer) => (isText(layer) ? [layer.fontSize] : [])))
    const byId = new Map(layers.map((layer) => [layer.id, layer]))
    const names = new Set(layers.map(({ name }) => name))
    const enclosure = (element: Layer): Layer => {
      for (let at = element.parent; at !== undefined;) {
        const holder = byId.get(at)
        if (holder !== undefined && (holder.dash === "dash" || names.has(`${holder.name} tab`))) return holder
        at = holder?.parent
      }
      return element
    }
    const gap = (a: Layer, b: Layer, at: "x" | "y", side: "w" | "h") =>
      Math.max(b.box[at] - a.box[at] - a.box[side], a.box[at] - b.box[at] - b.box[side])
    const gaps = linkedCards(layers).map(([from, to]) => {
      const horizontal = gap(from, to, "x", "w")
      const vertical = gap(from, to, "y", "h")
      if (horizontal <= vertical) return vertical
      const gutter = gap(enclosure(from), enclosure(to), "x", "w")
      return gutter > 0 ? gutter : horizontal
    })
    return size === undefined || gaps.length === 0 ? [] : [Math.min(...gaps) / size]
  },
}
