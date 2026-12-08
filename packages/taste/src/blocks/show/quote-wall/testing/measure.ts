import { isText, type Layer } from "../../../../testing/layers.js"

const quotes = (layers: readonly Layer[]) =>
  layers.filter((layer) => isText(layer) && /^Quote: .+ quote words$/.test(layer.name)).filter(isText)

const wordsIn = (said: string) => said.split(/\s+/).filter((word) => /\p{L}|\p{N}/u.test(word)).length

export const quoteWall = {
  "quote-wall-items": (layers: readonly Layer[]) => [quotes(layers).length],
  "quote-wall-size": (layers: readonly Layer[]) => quotes(layers).map(({ fontSize }) => fontSize),
  "quote-wall-words": (layers: readonly Layer[]) => quotes(layers).map(({ chars }) => wordsIn(chars)),
  "quote-wall-attribution-ratio": (layers: readonly Layer[]) =>
    quotes(layers).flatMap((quote) => {
      const by = layers.find(({ name }) => name === quote.name.replace(/ words$/, " by"))
      return by === undefined || !isText(by) ? [] : [by.fontSize / quote.fontSize]
    }),
}
