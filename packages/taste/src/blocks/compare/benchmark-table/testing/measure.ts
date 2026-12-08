import { isText, type Layer } from "../../../../testing/layers.js"
import { median } from "../../../../testing/measures/marks.js"

function tableOf(layers: readonly Layer[]) {
  const root = layers.find(({ parent }) => parent === undefined)
  const under = (parent: Layer) => layers.filter((layer) => layer.parent === parent.id)
  const rows = layers
    .filter(
      (layer) => root !== undefined && layer.parent === root.id && layer.name !== "Header" && layer.name !== "Title",
    )
    .toSorted((top, next) => top.box.y - next.box.y)
  const plots = rows.flatMap((row) => under(row).filter((cell) => under(cell).some(({ name }) => name === "Standard")))
  const columns = [...new Set(plots.map(({ name }) => name))].map((name) =>
    plots
      .filter((plot) => plot.name === name)
      .map((plot) => ({
        bar: under(plot).find(({ name: part }) => part === "Bar"),
        line: under(plot).find(({ name: part }) => part === "Standard"),
      })),
  )
  const pitch = median(rows.slice(1).map((row, at) => row.box.y - rows[at]!.box.y))
  const values = rows.flatMap((row) =>
    under(row).flatMap((cell) => under(cell).filter((layer) => layer.name === "Value" && isText(layer))),
  )
  return { rows, columns, pitch, values }
}

export const benchmarkTable = {
  "bench-bar-fill": (layers: readonly Layer[]) => {
    const { columns, pitch } = tableOf(layers)
    const bars = columns.flat().flatMap(({ bar }) => (bar === undefined ? [] : [bar.box.h]))
    return bars.length === 0 ? [] : [median(bars) / pitch]
  },
  "bench-row-pitch": (layers: readonly Layer[]) => {
    const { pitch, values } = tableOf(layers)
    const sizes = values.flatMap((value) => (isText(value) ? [value.fontSize] : []))
    return sizes.length === 0 ? [] : [pitch / median(sizes)]
  },
  "bench-reference-span": (layers: readonly Layer[]) =>
    tableOf(layers).columns.flatMap((column) => {
      const lines = column.flatMap(({ line }) => (line === undefined ? [] : [line.box]))
      const bars = column.flatMap(({ bar }) => (bar === undefined ? [] : [bar.box]))
      if (lines.length === 0 || bars.length === 0) return []
      const top = (boxes: readonly Layer["box"][]) => Math.min(...boxes.map(({ y }) => y))
      const bottom = (boxes: readonly Layer["box"][]) => Math.max(...boxes.map(({ y, h }) => y + h))
      return [(bottom(lines) - top(lines)) / (bottom(bars) - top(bars))]
    }),
}
