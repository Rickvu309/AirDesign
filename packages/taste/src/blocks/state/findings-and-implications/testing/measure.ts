import { isText, type Layer } from "../../../../testing/layers.js"
import { itemsOf } from "../../../../testing/measures/marks.js"

const wordsIn = (chars: string) => chars.split(/\s+/).filter((word) => word !== "").length
const most = (counts: readonly number[]) => (counts.length === 0 ? [] : [Math.max(...counts)])

export const findingsAndImplications = {
  "fi-pairs": (layers: readonly Layer[]) => [itemsOf(layers, "Pair").length],
  "fi-balance": (layers: readonly Layer[]) =>
    itemsOf(layers, "Finding").flatMap((finding) => {
      const implication = layers.find(({ name }) => name === finding.name.replace("Finding: ", "Implication: "))
      if (implication === undefined) return []
      const [narrow, wide] = [finding.box.w, implication.box.w].toSorted((a, b) => a - b)
      return [(narrow! / wide!) * 100]
    }),
  "fi-gutter-share": (layers: readonly Layer[]) => {
    const block = layers.find(({ name }) => name === "Findings and implications")
    if (block === undefined) return []
    return itemsOf(layers, "Found").flatMap((found) => {
      const means = layers.find(({ name }) => name === found.name.replace("Found: ", "Means: "))
      return means === undefined ? [] : [((means.box.x - (found.box.x + found.box.w)) / block.box.w) * 100]
    })
  },
  "fi-finding-words-max": (layers: readonly Layer[]) =>
    most(
      itemsOf(layers, "Finding")
        .filter(isText)
        .map(({ chars }) => wordsIn(chars)),
    ),
  "fi-implication-words-max": (layers: readonly Layer[]) =>
    most(
      itemsOf(layers, "Implication")
        .filter(isText)
        .map(({ chars }) => wordsIn(chars)),
    ),
}
