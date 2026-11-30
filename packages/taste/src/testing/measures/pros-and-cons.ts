import { nothingFound } from "../../blocks/pros-and-cons.js"
import type { Layer } from "../layers.js"

const sides = ["For", "Against"] as const
const balance = (values: readonly number[]) =>
  values.length < 2 ? [] : [(Math.min(...values) / Math.max(...values)) * 100]

export const prosAndCons = {
  "pros-and-cons-side-balance": (layers: readonly Layer[]) =>
    balance(sides.flatMap((side) => layers.filter(({ name }) => name === side).map(({ box }) => box.w))),
  "pros-and-cons-side-item-balance": (layers: readonly Layer[]) =>
    balance(
      sides.flatMap((side) =>
        layers
          .filter(({ name }) => name === `${side} points`)
          .map(({ chars = "" }) => (chars === nothingFound ? 0 : chars.split("\n").length)),
      ),
    ),
}
