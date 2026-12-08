import type { Layer } from "../../../../testing/layers.js"

export const figurePanels = {
  "figure-panels-panel-gutter": (layers: readonly Layer[]) => {
    const panels = layers.filter(({ name }) => name === "Panel picture")
    const gaps = panels
      .slice(1)
      .flatMap(({ box }, at) => {
        const before = panels[at]!.box
        return before.y === box.y ? [(100 * (box.x - before.x - before.w)) / ((box.w + before.w) / 2)] : []
      })
      .sort((a, b) => a - b)
    if (gaps.length === 0) return []
    return [(gaps[Math.floor((gaps.length - 1) / 2)]! + gaps[Math.floor(gaps.length / 2)]!) / 2]
  },
}
