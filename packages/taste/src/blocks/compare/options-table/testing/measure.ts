import type { Layer } from "../../../../testing/layers.js"

function headerColumns(layers: readonly Layer[]) {
  const root = layers.find(({ parent }) => parent === undefined)
  const header = layers.find(({ parent, name }) => root !== undefined && parent === root.id && name === "Header")
  return header === undefined
    ? []
    : layers.filter(({ parent, name }) => parent === header.id && name !== "Highlight").map(({ box }) => box)
}

export const optionsTable = {
  "options-criteria-width-share": (layers: readonly Layer[]) => {
    const [criteria, ...options] = headerColumns(layers)
    if (criteria === undefined || options.length === 0) return []
    const left = Math.min(criteria.x, ...options.map(({ x }) => x))
    const right = Math.max(criteria.x + criteria.w, ...options.map(({ x, w }) => x + w))
    return [(criteria.w / (right - left)) * 100]
  },
  "options-column-width-balance": (layers: readonly Layer[]) => {
    const widths = headerColumns(layers)
      .slice(1)
      .map(({ w }) => w)
    return widths.length === 0 ? [] : [(Math.min(...widths) / Math.max(...widths)) * 100]
  },
}
