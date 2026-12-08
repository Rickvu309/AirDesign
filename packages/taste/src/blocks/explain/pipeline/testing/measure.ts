import type { Layer } from "../../../../testing/layers.js"
import { itemsOf } from "../../../../testing/measures/marks.js"

const stagesOf = (layers: readonly Layer[]) => itemsOf(layers, "Stage").filter(({ shape }) => shape !== "line")

function routes(layers: readonly Layer[]) {
  const stages = stagesOf(layers)
  const source = stages.find(({ id }) => !layers.some(({ ends }) => ends?.[1] === id))
  const destination = stages.find(({ id }) => !layers.some(({ ends }) => ends?.[0] === id))
  if (source === undefined || destination === undefined) return []
  const lengths = (id: string): readonly number[] =>
    id === destination.id
      ? [1]
      : layers.flatMap(({ ends }) => (ends?.[0] === id ? lengths(ends[1]).map((length) => length + 1) : []))
  return lengths(source.id)
}

export const pipeline = {
  "pipeline-stages": (layers: readonly Layer[]) => [Math.max(...routes(layers))],
  "pipeline-routes": (layers: readonly Layer[]) => [routes(layers).length],
  "pipeline-forward-handoffs": (layers: readonly Layer[]) => {
    const boxes = new Map(stagesOf(layers).map(({ id, box }) => [id, box]))
    const handoffs = layers.flatMap(({ ends }) => {
      if (ends === undefined) return []
      const from = boxes.get(ends[0])
      const to = boxes.get(ends[1])
      return from === undefined || to === undefined ? [] : [to.x > from.x + from.w]
    })
    return handoffs.length === 0 ? [] : [(handoffs.filter(Boolean).length / handoffs.length) * 100]
  },
}
