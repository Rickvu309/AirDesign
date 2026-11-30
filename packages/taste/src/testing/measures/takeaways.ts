import { isText, type Layer } from "../layers.js"

const wordsIn = (chars: string) => chars.split(/\s+/).filter((word) => word !== "").length

const pointsOf = (layers: readonly Layer[]) => {
  const texts = layers.filter(isText)
  return layers
    .filter(({ name }) => /^Takeaway [0-9]+$/.test(name))
    .map(({ name }) => {
      const point = name.replace("Takeaway", "Point")
      return {
        lead: texts.find((layer) => layer.name === `${point} lead`),
        support: texts.find((layer) => layer.name === `${point} support`),
      }
    })
}

export const takeaways = {
  "takeaways-points": (layers: readonly Layer[]) => [pointsOf(layers).length],
  "takeaways-lead-words": (layers: readonly Layer[]) =>
    pointsOf(layers).flatMap(({ lead }) => (lead === undefined ? [] : [wordsIn(lead.chars)])),
  "takeaways-lead-ratio": (layers: readonly Layer[]) =>
    pointsOf(layers).flatMap(({ lead, support }) =>
      lead === undefined || support === undefined ? [] : [lead.fontSize / support.fontSize],
    ),
}
