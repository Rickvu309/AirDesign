import type { Layer } from "../../../../testing/layers.js"

function horizonColumns(layers: readonly Layer[]) {
  const root = layers.find(({ parent }) => parent === undefined)
  return layers
    .filter(({ parent, name }) => root !== undefined && parent === root.id && name.startsWith("Horizon: "))
    .map(({ box }) => box)
    .toSorted((left, right) => left.x - right.x)
}

const middle = (values: readonly number[]) => values.toSorted((left, right) => left - right)[values.length >> 1]!

export const nowNextLater = {
  "nnl-column-balance": (layers: readonly Layer[]) => {
    const widths = horizonColumns(layers).map(({ w }) => w)
    return widths.length === 0 ? [] : [Math.min(...widths) / Math.max(...widths)]
  },
  "nnl-gutter": (layers: readonly Layer[]) => {
    const columns = horizonColumns(layers)
    if (columns.length < 2) return []
    const gutters = columns.slice(1).map(({ x }, at) => x - (columns[at]!.x + columns[at]!.w))
    return [middle(gutters) / middle(columns.map(({ w }) => w))]
  },
}
