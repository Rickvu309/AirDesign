import { isText, type Layer, type TextLayer } from "../../../../testing/layers.js"

const cases = (layers: readonly Layer[]) => {
  const root = layers.find(({ name }) => name === "Cases")
  return layers.filter(({ parent }) => root !== undefined && parent === root.id)
}

const textOf = (layers: readonly Layer[], item: Layer, part: string): TextLayer | undefined => {
  const found = layers.find(({ name }) => name === `${item.name} ${part}`)
  return found !== undefined && isText(found) ? found : undefined
}

const wordsIn = (said: string) => said.split(/\s+/).filter((word) => /\p{L}|\p{N}/u.test(word)).length

export const caseCard = {
  "case-card-items": (layers: readonly Layer[]) => [cases(layers).length],
  "case-card-figure-size": (layers: readonly Layer[]) =>
    cases(layers).flatMap((item) => {
      const figure = textOf(layers, item, "figure")
      return figure === undefined ? [] : [figure.fontSize]
    }),
  "case-card-figure-ratio": (layers: readonly Layer[]) =>
    cases(layers).flatMap((item) => {
      const figure = textOf(layers, item, "figure")
      const did = textOf(layers, item, "did")
      return figure === undefined || did === undefined ? [] : [figure.fontSize / did.fontSize]
    }),
  "case-card-words": (layers: readonly Layer[]) =>
    cases(layers).flatMap((item) => {
      const did = textOf(layers, item, "did")
      return did === undefined ? [] : [wordsIn(did.chars)]
    }),
}
