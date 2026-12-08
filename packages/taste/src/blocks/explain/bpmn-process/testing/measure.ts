import type { Layer } from "../../../../testing/layers.js"

const task = (layer: Layer | undefined) =>
  layer?.shape === "rect" &&
  layer.stroke !== undefined &&
  layer.name.startsWith("Step: ") &&
  !layer.name.endsWith(" label")

export const bpmnProcess = {
  "bpmn-process-task-gap": (layers: readonly Layer[]) => {
    const byId = new Map(layers.map((layer) => [layer.id, layer]))
    return layers.flatMap(({ name, ends }) => {
      if (!name.startsWith("Sequence: ") || ends === undefined) return []
      const [from, to] = ends.map((id) => byId.get(id))
      return task(from) && task(to) && from?.box.y === to?.box.y && from && to
        ? [to.box.x - from.box.x - from.box.w]
        : []
    })
  },
  "bpmn-process-pool-inset": (layers: readonly Layer[]) =>
    layers
      .filter(({ name, shape }) => name.startsWith("Pool: ") && shape === undefined)
      .flatMap((pool) => {
        const tasks = layers.filter((layer) => layer.parent === pool.id && task(layer))
        return tasks.length === 0 ? [] : [Math.min(...tasks.map(({ box }) => box.y - pool.box.y - (pool.stroke ?? 0)))]
      }),
}
