import { isText, type Layer } from "../layers.js"
import { itemsOf } from "./marks.js"

const median = (values: readonly number[]) => {
  const sorted = values.toSorted((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 1 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2
}

const topics = (layers: readonly Layer[]) =>
  layers
    .filter(isText)
    .filter(({ name }) => name === "Topic")
    .toSorted((a, b) => a.box.y - b.box.y)

const details = (layers: readonly Layer[]) =>
  layers
    .filter(isText)
    .filter(({ name }) => name === "Detail")
    .toSorted((a, b) => a.box.y - b.box.y)

export const agenda = {
  "agenda-item-count": (layers: readonly Layer[]) => [itemsOf(layers, "Item").length],
  "agenda-item-size": (layers: readonly Layer[]) => topics(layers).map(({ fontSize }) => fontSize),
  "agenda-detail-offset": (layers: readonly Layer[]) => {
    const names = topics(layers)
    const asides = details(layers)
    return names.flatMap((topic, at) => {
      const aside = asides[at]
      return aside === undefined ? [] : [(aside.box.y - topic.box.y) / topic.fontSize]
    })
  },
  "agenda-item-pitch": (layers: readonly Layer[]) => {
    const names = topics(layers)
    if (names.length < 2) return []
    const pitches = names.slice(1).map((topic, at) => (topic.box.y - names[at]!.box.y) / topic.fontSize)
    return [median(pitches)]
  },
}
