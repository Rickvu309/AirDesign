import type { Layer } from "../../../../testing/layers.js"
import { median } from "../../../../testing/measures/marks.js"
import { pitchesOf, tableOf } from "../../../../testing/measures/table-rows.js"

export const rankingTable = {
  "rt-row-pitch": (layers: readonly Layer[]) => {
    const { rows } = tableOf(layers)
    const pitches = pitchesOf(rows, (at) => {
      const name = rows[at]!.named("Name")
      return name !== undefined && name.lines === 1 ? name.fontSize : undefined
    })
    return pitches.length === 0 ? [] : [median(pitches)]
  },
  "rt-rank-size": (layers: readonly Layer[]) =>
    tableOf(layers).rows.flatMap((row) => {
      const rank = row.named("Rank")
      const name = row.named("Name")
      return rank === undefined || name === undefined ? [] : [rank.fontSize / name.fontSize]
    }),
}
