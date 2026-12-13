import type { Layer } from "../layers.js"

export const zonesOf = (layers: readonly Layer[]) =>
  layers.filter(({ id, name }) => layers.some((each) => each.parent === id && each.name === `${name} tab`))

export const cardsIn = (layers: readonly Layer[], zone: Layer) =>
  layers.filter(({ parent, name }) => parent === zone.id && name.endsWith(" card"))

export const cardAround = (layers: readonly Layer[], id: string) => {
  const layer = layers.find((each) => each.id === id)
  const parent = layers.find((each) => each.id === layer?.parent)
  return parent?.name.endsWith(" card") === true ? parent : layer
}

export function neighbourGaps(layers: readonly Layer[]) {
  return zonesOf(layers).flatMap((zone) => {
    const cards = cardsIn(layers, zone)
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
    const xs = cardsIn(layers, zone).map(({ box }) => box.x)
    return xs.length === 0 ? [] : [Math.min(...xs) - zone.box.x]
  })
}
