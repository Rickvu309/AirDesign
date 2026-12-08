import type { Layer } from "../../../../testing/layers.js"

const items = (layers: readonly Layer[]) => layers.filter(({ name }) => name.startsWith("Item: "))

export const hubAndSpoke = {
  "hub-to-item-size": (layers: readonly Layer[]) => {
    const hub = layers.find(({ name }) => name === "Hub")
    const around = items(layers)
    if (hub === undefined || around.length === 0) return []
    const longest = Math.max(...around.map(({ box }) => Math.max(box.w, box.h)))
    return [Math.max(hub.box.w, hub.box.h) / longest]
  },
  "hub-item-count": (layers: readonly Layer[]) => {
    const around = items(layers)
    return around.length === 0 ? [] : [around.length]
  },
}
