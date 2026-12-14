import type { Layer } from "../../../../testing/layers.js"
import { elementNameSize, stageGaps, stageInsets } from "../../../../testing/measures/pipeline-columns.js"

const lanesOf = (layers: readonly Layer[]) =>
  layers.find(({ name }) => name === "Lanes") ?? layers.find(({ name }) => name === "System")

const laneGaps = (layers: readonly Layer[]) => {
  const lanes = lanesOf(layers)
  const columns = layers.filter(({ parent, dash }) => parent === lanes?.id && dash === "dash")
  return columns.slice(1).map(({ box }, index) => box.x - columns[index]!.box.x - columns[index]!.box.w)
}

const handoffGaps = (layers: readonly Layer[]) => {
  const lanes = lanesOf(layers)
  if (lanes === undefined) return []
  const bands = layers.filter(
    ({ parent, name, id }) => parent === lanes.parent && id !== lanes.id && !name.includes(" to "),
  )
  return bands.flatMap(({ box }) =>
    box.y + box.h <= lanes.box.y
      ? [lanes.box.y - box.y - box.h]
      : box.y >= lanes.box.y + lanes.box.h
        ? [box.y - lanes.box.y - lanes.box.h]
        : [],
  )
}

export const multiAgentSystem = {
  "multi-agent-system-element-name-size": elementNameSize,
  "multi-agent-system-peer-gap": (layers: readonly Layer[]) =>
    layers.some(({ name }) => name === "Lanes") ? [...laneGaps(layers), ...handoffGaps(layers)] : stageGaps(layers),
  "multi-agent-system-zone-padding": (layers: readonly Layer[]) => stageInsets(layers, lanesOf(layers)),
}
