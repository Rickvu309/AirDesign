import type { Layer } from "../layers.js"

export const cardsOf = (layers: readonly Layer[]): readonly Layer["box"][] =>
  layers
    .filter(({ name }) => name.startsWith("Card: "))
    .map(({ box }) => box)
    .toSorted((left, right) => left.x - right.x)

export const balanceOf = (boxes: readonly Layer["box"][]): readonly number[] => {
  const widths = boxes.map(({ w }) => w)
  return widths.length === 0 ? [] : [(Math.min(...widths) / Math.max(...widths)) * 100]
}

export const gapsOf = (boxes: readonly Layer["box"][]): readonly number[] =>
  boxes.slice(1).map(({ x }, at) => x - (boxes[at]!.x + boxes[at]!.w))
