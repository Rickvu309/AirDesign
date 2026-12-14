import { isText, type Layer, type TextLayer } from "../../../../testing/layers.js"
import { commonest } from "../../../../testing/measures/marks.js"
import { linkedCards, zoneBoxes } from "../../../../testing/measures/zone-cards.js"

type Box = Layer["box"]

const holds = (outer: Box, inner: Box) =>
  outer.x <= inner.x &&
  outer.y <= inner.y &&
  outer.x + outer.w >= inner.x + inner.w &&
  outer.y + outer.h >= inner.y + inner.h

function cellsOf(layers: readonly Layer[]): readonly Box[] {
  const groups = new Map<string, Box[]>()
  for (const box of zoneBoxes(layers)) {
    const key = `${String(Math.round(box.x))}:${String(Math.round(box.w))}`
    groups.set(key, [...(groups.get(key) ?? []), box])
  }
  const largest = [...groups.values()].toSorted((one, two) => two.length - one.length)[0] ?? []
  return largest.toSorted((one, two) => one.y - two.y)
}

export const cellArchitecture = {
  "cell-architecture-element-name-size": (layers: readonly Layer[], slide: { readonly h: number }) => {
    const names = layers.filter(
      (layer): layer is TextLayer =>
        isText(layer) &&
        (layer.name.endsWith(" words") || layer.name.endsWith(" label") || layer.name.endsWith(" name")),
    )
    const size = commonest(names.map(({ fontSize }) => fontSize))
    return size === undefined ? [] : [(size * 1080) / slide.h]
  },
  "cell-architecture-element-gap": (layers: readonly Layer[]) => {
    const cells = cellsOf(layers)
    return cells.slice(1).map((cell, at) => cell.y - cells[at]!.y - cells[at]!.h)
  },
  "cell-architecture-zone-padding": cellPadding,
  "cell-architecture-poster-zone-padding": cellPadding,
}

function cellPadding(layers: readonly Layer[]) {
  const cards = [...new Set(linkedCards(layers).flat())].map(({ box }) => box)
  return cellsOf(layers).flatMap((cell) => {
    const inside = cards.filter((card) => holds(cell, card))
    return inside.length === 0 ? [] : [Math.min(...inside.map(({ x }) => x - cell.x))]
  })
}
