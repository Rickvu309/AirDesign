import { isText, type Layer } from "../../../../testing/layers.js"

const trendLines = (layers: readonly Layer[]) => layers.filter((layer) => layer.name === "Trend" && !isText(layer))

export const sparklineTable = {
  "sparkt-line-aspect": (layers: readonly Layer[]) => trendLines(layers).map(({ box }) => box.w / box.h),
  "sparkt-rows": (layers: readonly Layer[]) => [trendLines(layers).length],
}
