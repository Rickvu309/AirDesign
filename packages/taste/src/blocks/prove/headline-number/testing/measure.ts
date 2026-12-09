import { isText, type Layer } from "../../../../testing/layers.js"

const pair = (layers: readonly Layer[]) => {
  const texts = layers.filter(isText)
  const number = texts.find(({ name }) => name === "Number")
  const words = texts.find(({ name }) => name === "Words")
  return number === undefined || words === undefined ? [] : [{ number, words }]
}

export const headlineNumber = {
  "headline-number-size": (layers: readonly Layer[]) => pair(layers).map(({ number }) => number.fontSize),
  "headline-number-words-ratio": (layers: readonly Layer[]) =>
    pair(layers).map(({ number, words }) => number.fontSize / words.fontSize),
}
