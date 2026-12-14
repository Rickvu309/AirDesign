import { isText, type Layer, type TextLayer } from "../../../../testing/layers.js"
import { commonest } from "../../../../testing/measures/marks.js"

type Box = Layer["box"]

const cardsOf = (layers: readonly Layer[]): readonly Box[] => {
  const byId = new Map(layers.map((layer) => [layer.id, layer]))
  return layers.flatMap((layer) => {
    const card =
      isText(layer) && (layer.name.endsWith(" words") || layer.name.endsWith(" label"))
        ? byId.get(layer.parent ?? "")
        : undefined
    return card === undefined ? [] : [card.box]
  })
}

export function rowGaps(layers: readonly Layer[]): readonly number[] {
  const cards = cardsOf(layers).toSorted((one, two) => one.y - two.y || one.x - two.x)
  return cards.slice(1).flatMap((card, at) => {
    const before = cards[at]!
    return Math.abs(card.y - before.y) < 1 ? [card.x - before.x - before.w] : []
  })
}

export const hpcCluster = {
  "hpc-cluster-element-name-size": (layers: readonly Layer[], slide: { readonly h: number }) => {
    const words = layers.filter((layer): layer is TextLayer => isText(layer) && layer.name.endsWith(" words"))
    const size = commonest(words.map(({ fontSize }) => fontSize))
    return size === undefined ? [] : [(size * 1080) / slide.h]
  },
  "hpc-cluster-poster-name-size": (layers: readonly Layer[], slide: { readonly h: number }) => {
    const names = layers.filter((layer): layer is TextLayer => isText(layer) && layer.name.endsWith(" name"))
    const size = commonest(names.map(({ fontSize }) => fontSize))
    return size === undefined ? [] : [(size * 1080) / slide.h]
  },
  "hpc-cluster-element-gap": rowGaps,
}
