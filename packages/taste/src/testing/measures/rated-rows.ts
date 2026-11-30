import { isText, type Layer } from "../layers.js"
import { itemsOf } from "./marks.js"

const wordsIn = (chars: string) => chars.split(/\s+/).filter((word) => word !== "").length
const claimsOf = (layers: readonly Layer[], role: string) =>
  itemsOf(layers, role).flatMap((holder) => layers.filter(isText).filter(({ parent }) => parent === holder.id))

export const ratedRowMeasures = (role: string) => ({
  rows: (layers: readonly Layer[]) => [itemsOf(layers, role).length],
  wordsMax: (layers: readonly Layer[]) => {
    const counts = claimsOf(layers, role).map(({ chars }) => wordsIn(chars))
    return counts.length === 0 ? [] : [Math.max(...counts)]
  },
})
