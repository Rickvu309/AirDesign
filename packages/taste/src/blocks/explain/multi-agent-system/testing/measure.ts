import { isText, type Layer } from "../../../../testing/layers.js"
import { elementNameSize, stageGaps } from "../../../../testing/measures/pipeline-columns.js"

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

const specialistGaps = (layers: readonly Layer[]) => {
  const named = new Map(layers.map((layer) => [layer.name, layer]))
  const footprints = layers
    .filter(({ name }) => named.has(`${name} icon`) && named.has(`${name} words`))
    .map((tile) => {
      const name = named.get(`${tile.name} name`)
      const ink = name !== undefined && isText(name) ? name.ink : tile.box
      const left = Math.min(tile.box.x, ink.x)
      return { left, right: Math.max(tile.box.x + tile.box.w, ink.x + ink.w) }
    })
    .toSorted((a, b) => a.left - b.left)
  return footprints.slice(1).map(({ left }, index) => left - footprints[index]!.right)
}

const peerGaps = (layers: readonly Layer[]) => {
  if (layers.some(({ name }) => name === "Lanes")) return [...laneGaps(layers), ...handoffGaps(layers)]
  const stages = stageGaps(layers)
  return stages.length > 0 ? stages : specialistGaps(layers)
}

export const multiAgentSystem = {
  "multi-agent-system-element-name-size": elementNameSize,
  "multi-agent-system-peer-gap": peerGaps,
}
