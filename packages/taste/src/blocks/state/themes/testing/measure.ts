import { isText, type Layer } from "../../../../testing/layers.js"
import { itemsOf } from "../../../../testing/measures/marks.js"

const wordsIn = (chars: string) => chars.split(/\s+/).filter((word) => /[\p{L}\p{N}]/u.test(word)).length
const quotesOf = (layers: readonly Layer[]) =>
  layers.filter(isText).filter(({ name }) => name.startsWith("Quote: ") && name.endsWith(" words"))

export const themes = {
  "th-count": (layers: readonly Layer[]) => [itemsOf(layers, "Finding").length],
  "th-quote-words-max": (layers: readonly Layer[]) => {
    const counts = quotesOf(layers).map(({ chars }) => wordsIn(chars))
    return counts.length === 0 ? [] : [Math.max(...counts)]
  },
  "th-size-ratio": (layers: readonly Layer[]) =>
    itemsOf(layers, "Finding")
      .filter(isText)
      .flatMap((finding) => {
        const quote = layers.find(({ name }) => name === `${finding.name.replace("Finding: ", "Quote: ")} words`)
        return quote === undefined || !isText(quote) ? [] : [finding.fontSize / quote.fontSize]
      }),
}
