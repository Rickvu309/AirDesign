import type { Layer } from "../../../../testing/layers.js"
import { envelope } from "../../../../testing/measures/picture-envelope.js"

const panels = (layers: readonly Layer[]) => layers.filter(({ name }) => /^Scene: .+ picture$/.test(name))

export const storyboard = {
  "storyboard-exhibit-proportion": (layers: readonly Layer[]) =>
    envelope(layers.filter(({ name }) => /^Scene: .+ (picture|caption|number)$/.test(name) || name === "Scenario")),
  "storyboard-panel-count": (layers: readonly Layer[]) => [panels(layers).length],
  "storyboard-panel-gap-share": (layers: readonly Layer[]) => {
    const tiles = panels(layers)
    const rowOf = new Map(layers.map(({ id, parent }) => [id, parent]))
    return tiles.slice(1).flatMap(({ parent, box }, at) => {
      const before = tiles[at]!
      return rowOf.get(before.parent ?? "") === rowOf.get(parent ?? "")
        ? [(box.x - before.box.x - before.box.w) / before.box.w]
        : []
    })
  },
}
