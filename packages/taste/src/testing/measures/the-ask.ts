import { isText, type Layer } from "../layers.js"

const wordsIn = (chars: string) => chars.split(/\s+/).filter((word) => word !== "").length

export const theAsk = {
  "ask-figure-size": (layers: readonly Layer[]) =>
    layers
      .filter(isText)
      .filter(({ name }) => name === "Figure")
      .map(({ fontSize }) => fontSize),
  "ask-items": (layers: readonly Layer[]) => [layers.filter(({ name }) => /^Use \d+$/.test(name)).length],
  "ask-words": (layers: readonly Layer[]) => {
    const said = layers.filter(isText).filter(({ name }) => name === "Figure" || name === "Ask")
    return said.length === 0 ? [] : [said.reduce((total, { chars }) => total + wordsIn(chars), 0)]
  },
}
