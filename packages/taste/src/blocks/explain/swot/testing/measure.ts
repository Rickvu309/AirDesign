import { isText, type Layer } from "../../../../testing/layers.js"

const titles = ["Strengths", "Weaknesses", "Opportunities", "Threats"]

const cellWidths = (layers: readonly Layer[]) =>
  layers.filter(({ name }) => titles.includes(name)).map(({ box }) => box.w)

const pointCounts = (layers: readonly Layer[]) =>
  titles.map((title) => {
    const points = layers.find((layer) => layer.name === `${title} points`)
    return points === undefined || !isText(points) ? 0 : points.chars.split("\n").filter((line) => line !== "").length
  })

export const swot = {
  "swot-cell-balance": (layers: readonly Layer[]) => {
    const widths = cellWidths(layers)
    return widths.length === titles.length ? [(Math.min(...widths) / Math.max(...widths)) * 100] : []
  },
  "swot-group-item-balance": (layers: readonly Layer[]) => {
    const counts = pointCounts(layers)
    const most = Math.max(...counts)
    return [most === 0 ? 0 : (Math.min(...counts) / most) * 100]
  },
}
