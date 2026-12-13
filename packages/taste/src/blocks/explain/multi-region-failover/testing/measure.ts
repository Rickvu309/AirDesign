import { isText, type Layer } from "../../../../testing/layers.js"

export const multiRegionFailover = {
  "multi-region-failover-element-name-size": (layers: readonly Layer[], slide: { readonly h: number }) => {
    const tiles = new Set(
      layers.flatMap(({ name }) => (name.endsWith(" tile") ? [name.slice(0, -" tile".length)] : [])),
    )
    return layers.flatMap((layer) =>
      isText(layer) && layer.name.endsWith(" name") && tiles.has(layer.name.slice(0, -" name".length))
        ? [(layer.fontSize * 1080) / slide.h]
        : [],
    )
  },
  "multi-region-failover-zone-padding": (layers: readonly Layer[]) => {
    const names = new Set(layers.map(({ name }) => name))
    return layers.flatMap(({ name, box: zone }) => {
      if (!names.has(`${name} tab`)) return []
      const inside = layers.filter(
        ({ box }) =>
          box !== zone &&
          box.w > 0 &&
          box.x >= zone.x &&
          box.y >= zone.y &&
          box.x + box.w <= zone.x + zone.w &&
          box.y + box.h <= zone.y + zone.h,
      )
      return inside.length === 0 ? [] : [Math.min(...inside.map(({ box }) => box.x - zone.x))]
    })
  },
}
