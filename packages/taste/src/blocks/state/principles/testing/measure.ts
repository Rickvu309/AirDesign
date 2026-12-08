import { isText, type Layer } from "../../../../testing/layers.js"
import { itemsOf } from "../../../../testing/measures/marks.js"

const wordsIn = (chars: string) => chars.split(/\s+/).filter((word) => word !== "").length

export const principles = {
  "pr-count": (layers: readonly Layer[]) => [itemsOf(layers, "Name").length],
  "pr-name-ratio": (layers: readonly Layer[]) =>
    itemsOf(layers, "Name")
      .filter(isText)
      .flatMap((name) => {
        const meaning = layers.find((layer) => layer.name === name.name.replace("Name: ", "Explanation: "))
        return meaning === undefined || !isText(meaning) ? [] : [name.fontSize / meaning.fontSize]
      }),
  "pr-explanation-words-max": (layers: readonly Layer[]) => {
    const counts = itemsOf(layers, "Explanation")
      .filter(isText)
      .map(({ chars }) => wordsIn(chars))
    return counts.length === 0 ? [] : [Math.max(...counts)]
  },
}
