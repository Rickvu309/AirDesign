import { isText, type Layer } from "../../../../testing/layers.js"

const tiles = (layers: readonly Layer[]) => layers.filter(({ name }) => /^Tile: .+ picture$/.test(name))
const area = ({ box }: Layer) => box.w * box.h

export const pictureGrid = {
  "picture-grid-tiles": (layers: readonly Layer[]) => [tiles(layers).length],
  "picture-grid-gutter-share": (layers: readonly Layer[]) => {
    const found = tiles(layers).toSorted((a, b) => a.box.y - b.box.y || a.box.x - b.box.x)
    return found.slice(1).flatMap((tile, at) => {
      const before = found[at]!
      return tile.box.y === before.box.y ? [((tile.box.x - (before.box.x + before.box.w)) / before.box.w) * 100] : []
    })
  },
  "picture-grid-tile-balance": (layers: readonly Layer[]) => {
    const areas = tiles(layers).map(area)
    return areas.length === 0 ? [] : [(Math.min(...areas) / Math.max(...areas)) * 100]
  },
  "picture-grid-caption-size": (layers: readonly Layer[]) =>
    layers.filter((layer) => isText(layer) && /^Tile: .+ label$/.test(layer.name)).map(({ fontSize }) => fontSize!),
}
