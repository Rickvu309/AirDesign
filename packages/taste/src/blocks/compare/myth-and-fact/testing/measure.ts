import { isText, type Layer } from "../../../../testing/layers.js"

function pairsOf(layers: readonly Layer[]) {
  return layers
    .filter(({ name }) => name.startsWith("Pair: "))
    .flatMap((pair) => {
      const held = layers.filter(({ parent }) => parent === pair.id)
      const myth = held.find(({ name }) => name === "Myth")
      const fact = held.find(({ name }) => name === "Fact")
      const words = layers.find(({ parent, name }) => parent === fact?.id && name === "Words")
      return myth === undefined || fact === undefined || words === undefined ? [] : [{ myth, fact, words }]
    })
}

export const mythAndFact = {
  "myth-fact-fact-prominence": (layers: readonly Layer[]) =>
    pairsOf(layers).flatMap(({ myth, words }) =>
      isText(myth) && isText(words) ? [words.fontSize / myth.fontSize] : [],
    ),
  "myth-fact-side-balance": (layers: readonly Layer[]) =>
    pairsOf(layers).map(({ myth, fact }) => (fact.box.w / myth.box.w) * 100),
}
