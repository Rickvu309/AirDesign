import type { Layer } from "../../../../testing/layers.js"
import { pitchesOf, tableOf } from "../../../../testing/measures/table-rows.js"

export const featureMatrix = {
  "fm-label-share": (layers: readonly Layer[]) => {
    const { header, columns } = tableOf(layers)
    return header === undefined || columns.length < 2 ? [] : [((columns[1]!.x - header.box.x) / header.box.w) * 100]
  },
  "fm-column-balance": (layers: readonly Layer[]) => {
    const widths = tableOf(layers)
      .columns.slice(1)
      .map(({ w }) => w)
    return widths.length === 0 ? [] : [(Math.min(...widths) / Math.max(...widths)) * 100]
  },
  "fm-row-pitch": (layers: readonly Layer[]) => {
    const { rows } = tableOf(layers)
    return pitchesOf(rows, (at) => {
      const row = rows[at]!
      const name = row.first === undefined ? undefined : row.named(row.first.name)
      return name !== undefined && name.lines === 1 ? name.fontSize : undefined
    })
  },
}
