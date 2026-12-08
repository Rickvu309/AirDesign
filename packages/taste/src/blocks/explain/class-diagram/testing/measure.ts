import type { Layer } from "../../../../testing/layers.js"

export const classDiagram = {
  "class-diagram-link-gap": (layers: readonly Layer[]) => {
    const byId = new Map(layers.map((layer) => [layer.id, layer]))
    const classifier = (id: string) => {
      const layer = byId.get(id)
      return layer?.name.startsWith("End: ") && layer.parent !== undefined ? byId.get(layer.parent) : layer
    }
    return layers.flatMap(({ name, ends, box }) => {
      if (!name.startsWith("Relation: ") || ends === undefined) return []
      const a = classifier(ends[0])?.box
      const b = classifier(ends[1])?.box
      if (a === undefined || b === undefined) return []
      return box.w > 0 ? [Math.max(a.x - b.x - b.w, b.x - a.x - a.w)] : [Math.max(a.y - b.y - b.h, b.y - a.y - a.h)]
    })
  },
}
