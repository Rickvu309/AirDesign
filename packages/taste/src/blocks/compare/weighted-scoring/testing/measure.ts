import { isText, type Layer } from "../../../../testing/layers.js"

export const weightedScoring = {
  "ws-total-size": (layers: readonly Layer[]) =>
    layers
      .filter(({ name }) => name.startsWith("Option: "))
      .flatMap((row) => {
        const holders = layers.filter(({ parent }) => parent === row.id)
        const scoreIn = (holder: Layer | undefined) =>
          layers.find((layer) => layer.parent === holder?.id && layer.name === "Score" && isText(layer))
        const total = scoreIn(holders.find(({ name }) => name === "Total"))
        const scores = holders
          .filter(({ name }) => name !== "Total")
          .map(scoreIn)
          .filter((layer) => layer !== undefined)
        return total === undefined || !isText(total)
          ? []
          : scores.flatMap((each) => (isText(each) ? [total.fontSize / each.fontSize] : []))
      }),
}
