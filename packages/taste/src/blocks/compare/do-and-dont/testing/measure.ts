import type { Layer } from "../../../../testing/layers.js"
import { itemsOf } from "../../../../testing/measures/marks.js"

const sides = ["Do", "Don’t"] as const
const balance = (values: readonly number[]) =>
  values.length < 2 ? [] : [(Math.min(...values) / Math.max(...values)) * 100]

function headed(layers: readonly Layer[], name: string) {
  const header = layers.find((layer) => layer.name === "Header")
  return layers.filter((layer) => layer.name === name && layer.parent === header?.id)
}

function written(layers: readonly Layer[], name: string) {
  const pairs = new Set(itemsOf(layers, "Pair").map(({ id }) => id))
  return layers.filter(
    (layer) => layer.name === name && layer.parent !== undefined && pairs.has(layer.parent) && layer.chars !== "",
  )
}

export const doAndDont = {
  "do-and-dont-side-balance": (layers: readonly Layer[]) =>
    balance(sides.flatMap((side) => headed(layers, side).map(({ box }) => box.w))),
  "do-and-dont-side-item-balance": (layers: readonly Layer[]) =>
    balance(sides.map((side) => written(layers, side).length)),
}
