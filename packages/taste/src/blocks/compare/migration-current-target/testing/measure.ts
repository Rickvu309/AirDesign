import type { Layer } from "../../../../testing/layers.js"

type Box = Layer["box"]

const bandsOf = (layers: readonly Layer[]): readonly Box[] =>
  layers.filter(({ name, box }) => (name === "Current" || name === "Target") && box.h > 0).map(({ box }) => box)

const cardsOf = (layers: readonly Layer[]) =>
  layers.filter(
    ({ name, filled }) =>
      (filled === true && /^(?:Current|Target) \S+$/.test(name) && !/ (?:field|tab)$/.test(name)) ||
      /^(?:Current|Target) \S+ component$/.test(name),
  )

const holds = (outer: Box, inner: Box) =>
  outer.x <= inner.x &&
  outer.y <= inner.y &&
  inner.x + inner.w <= outer.x + outer.w &&
  inner.y + inner.h <= outer.y + outer.h

export const migrationCurrentTarget = {
  "migration-current-target-element-or-zone-gap": (layers: readonly Layer[]) => {
    const bands = bandsOf(layers).toSorted((one, two) => one.y - two.y)
    const between = bands.slice(1).map((lower, at) => lower.y - bands[at]!.y - bands[at]!.h)
    const cards = cardsOf(layers)
    const beside = cards.flatMap((left) => {
      const right = cards
        .filter(({ box }) => box.y === left.box.y && box.x > left.box.x)
        .toSorted((one, two) => one.box.x - two.box.x)[0]
      return right === undefined ? [] : [right.box.x - left.box.x - left.box.w]
    })
    return [...between, ...beside]
  },
  "migration-current-target-zone-padding": (layers: readonly Layer[]) => {
    const cards = cardsOf(layers)
    return bandsOf(layers).flatMap((band) => {
      const held = cards.filter((card) => holds(band, card.box)).map(({ box }) => box.x - band.x)
      return held.length === 0 ? [] : [Math.min(...held)]
    })
  },
}
