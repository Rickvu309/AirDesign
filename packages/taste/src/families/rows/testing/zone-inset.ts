import type { Layer } from "../../../testing/layers.js"

export const zoneInset = (layers: readonly Layer[]) =>
  layers.flatMap(({ id, dash, box }) => {
    if (dash !== "dash") return []
    const contents = layers.find(({ name, parent }) => parent === id && name.endsWith(" parts"))
    const row = layers.find(({ name, parent }) => parent === contents?.id && name.endsWith(" rows"))
    const left = layers.find(({ parent }) => parent === row?.id)
    return left === undefined ? [] : [left.box.x - box.x]
  })
