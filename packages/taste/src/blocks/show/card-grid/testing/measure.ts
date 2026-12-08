import { isText, type Layer } from "../../../../testing/layers.js"

const cards = (layers: readonly Layer[]) => {
  const grid = layers.find(({ name }) => name === "Cards")
  return layers.filter(({ parent }) => grid !== undefined && parent === grid.id)
}

const partOf = (layers: readonly Layer[], card: Layer, part: string) =>
  layers.find(({ name }) => name === `${card.name} ${part}`)

const sizeOf = (layer: Layer | undefined) => (layer !== undefined && isText(layer) ? layer.fontSize : undefined)

export const cardGrid = {
  "card-grid-items": (layers: readonly Layer[]) => [cards(layers).length],
  "card-grid-picture-share": (layers: readonly Layer[]) =>
    cards(layers).flatMap((card) => {
      const picture = partOf(layers, card, "picture")
      return picture === undefined ? [] : [(picture.box.h / card.box.h) * 100]
    }),
  "card-grid-title-size": (layers: readonly Layer[]) =>
    cards(layers).flatMap((card) => {
      const size = sizeOf(partOf(layers, card, "title"))
      return size === undefined ? [] : [size]
    }),
  "card-grid-line-ratio": (layers: readonly Layer[]) =>
    cards(layers).flatMap((card) => {
      const title = sizeOf(partOf(layers, card, "title"))
      const line = sizeOf(partOf(layers, card, "line"))
      return title === undefined || line === undefined ? [] : [line / title]
    }),
  "card-grid-gutter-share": (layers: readonly Layer[]) => {
    const found = cards(layers).toSorted((a, b) => a.box.y - b.box.y || a.box.x - b.box.x)
    return found.slice(1).flatMap((card, at) => {
      const before = found[at]!
      return card.box.y === before.box.y ? [((card.box.x - (before.box.x + before.box.w)) / before.box.w) * 100] : []
    })
  },
}
