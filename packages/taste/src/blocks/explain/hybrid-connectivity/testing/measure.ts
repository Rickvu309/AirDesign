import { isText, type Layer } from "../../../../testing/layers.js"

const endpoints = (layers: readonly Layer[]) => new Set(layers.flatMap(({ ends }) => ends ?? []))

function nearestZone(layer: Layer, byId: ReadonlyMap<string, Layer>) {
  for (let at = layer.parent; at !== undefined;) {
    const holder = byId.get(at)
    if (holder?.dash === "dash") return holder
    at = holder?.parent
  }
  return undefined
}

function outermostZone(layer: Layer, byId: ReadonlyMap<string, Layer>) {
  let found: Layer | undefined
  for (let at = layer.parent; at !== undefined;) {
    const holder = byId.get(at)
    if (holder?.dash === "dash") found = holder
    at = holder?.parent
  }
  return found
}

export const hybridConnectivity = {
  "hybrid-connectivity-element-name-size": (layers: readonly Layer[], slide: { readonly h: number }) => {
    const joined = endpoints(layers)
    return layers.flatMap((layer) =>
      isText(layer) && (joined.has(layer.id) || (layer.parent !== undefined && joined.has(layer.parent)))
        ? [(layer.fontSize * 1080) / slide.h]
        : [],
    )
  },
  "hybrid-connectivity-link-gap": (layers: readonly Layer[]) => {
    const byId = new Map(layers.map((layer) => [layer.id, layer]))
    return layers.flatMap(({ ends }) => {
      if (ends === undefined) return []
      const from = byId.get(ends[0])
      const to = byId.get(ends[1])
      if (from === undefined || to === undefined) return []
      const [outer, other] = [outermostZone(from, byId), outermostZone(to, byId)]
      if (outer === undefined || other === undefined || outer.id === other.id) return []
      const { box: left } = from
      const { box: right } = to
      return [Math.max(right.x - left.x - left.w, left.x - right.x - right.w)]
    })
  },
  "hybrid-connectivity-zone-padding": (layers: readonly Layer[]) => {
    const joined = endpoints(layers)
    const byId = new Map(layers.map((layer) => [layer.id, layer]))
    return layers.flatMap((layer) => {
      if (!joined.has(layer.id)) return []
      const holder = nearestZone(layer, byId)
      if (holder === undefined) return []
      const { box } = layer
      const left = box.x - holder.box.x
      const right = holder.box.x + holder.box.w - box.x - box.w
      return [Math.min(left, right)]
    })
  },
}
