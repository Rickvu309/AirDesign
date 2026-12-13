import { isText, type Layer } from "../../../../testing/layers.js"

const shardNameInk = new Map([
  ["Source Sans 3 SemiBold", 718 / 1000],
  ["IBM Plex Sans SemiBold", 752 / 1000],
  ["Inter SemiBold", 1533 / 2048],
  ["Geist SemiBold", 742 / 1000],
])

export const dataPartitioning = {
  "data-partitioning-name-ink": (layers: readonly Layer[], slide: { readonly h: number }) => {
    const name = layers.find(({ name }) => name === "Shard 1 name")
    if (name === undefined || !isText(name)) return []
    const band = shardNameInk.get(name.fontFamily ?? "") ?? shardNameInk.get(`${name.fontFamily ?? ""} SemiBold`)
    return band === undefined ? [] : [name.fontSize * band * (1080 / slide.h)]
  },
  "data-partitioning-assignment-gap": (layers: readonly Layer[]) => {
    const byId = new Map(layers.map((layer) => [layer.id, layer]))
    return layers.flatMap(({ name, ends }) => {
      if (!name.startsWith("Assign ") || ends === undefined) return []
      const range = byId.get(ends[0])
      const shard = byId.get(ends[1])
      return range === undefined || shard === undefined ? [] : [shard.box.y - range.box.y - range.box.h]
    })
  },
  "data-partitioning-group-clearance": (layers: readonly Layer[]) => {
    const shard = layers.find(({ name }) => name === "Shard 1")
    const replica = layers.find(({ name }) => name === "Shard 1 replica row 1")
    return shard === undefined || replica === undefined
      ? []
      : [shard.box.x + shard.box.w - replica.box.x - replica.box.w]
  },
}
