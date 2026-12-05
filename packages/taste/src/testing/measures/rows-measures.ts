import type { Layer } from "../layers.js"

function rowsOf(layers: readonly Layer[], zone: Layer) {
  const contents = layers.find(({ name, parent }) => parent === zone.id && name.endsWith(" parts"))
  const rows = layers.find(({ name, parent }) => parent === contents?.id && name.endsWith(" rows"))
  return layers.filter(({ parent }) => parent !== undefined && parent === rows?.id)
}

const zonesOf = (layers: readonly Layer[]) => layers.filter(({ dash }) => dash === "dash")

export function neighbourGaps(layers: readonly Layer[]) {
  return zonesOf(layers).flatMap((zone) => {
    const cards = rowsOf(layers, zone)
    return cards.flatMap((one, index) =>
      cards.slice(index + 1).flatMap((two) => {
        const across = Math.max(one.box.x, two.box.x) - Math.min(one.box.x + one.box.w, two.box.x + two.box.w)
        const down = Math.max(one.box.y, two.box.y) - Math.min(one.box.y + one.box.h, two.box.y + two.box.h)
        if (across > 0 && down < 0) return [across]
        if (down > 0 && across < 0) return [down]
        return []
      }),
    )
  })
}

export function zoneInsets(layers: readonly Layer[]) {
  return zonesOf(layers).flatMap((zone) => {
    const left = rowsOf(layers, zone).reduce<Layer | undefined>(
      (first, card) => (first === undefined || card.box.x < first.box.x ? card : first),
      undefined,
    )
    return left === undefined ? [] : [left.box.x - zone.box.x]
  })
}
