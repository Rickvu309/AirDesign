import { isText, type Layer } from "../../../../testing/layers.js"

const people = (layers: readonly Layer[]) => {
  const named = layers.filter(({ name }) => name.startsWith("Person: "))
  const inside = new Set(named.map(({ id }) => id))
  return named.filter(({ parent }) => !inside.has(parent ?? ""))
}

const partOf = (layers: readonly Layer[], person: Layer, part: RegExp) =>
  layers.filter(({ name }) => name.startsWith(`${person.name} `) && part.test(name.slice(person.name.length + 1)))

const nameSize = (layers: readonly Layer[], person: Layer) =>
  partOf(layers, person, /^name$/).filter(isText)[0]?.fontSize

export const contact = {
  "contact-people": (layers: readonly Layer[]) => [people(layers).length],
  "contact-name-size": (layers: readonly Layer[]) =>
    people(layers).flatMap((person) => {
      const size = nameSize(layers, person)
      return size === undefined ? [] : [size]
    }),
  "contact-detail-ratio": (layers: readonly Layer[]) =>
    people(layers).flatMap((person) => {
      const size = nameSize(layers, person)
      return size === undefined
        ? []
        : partOf(layers, person, /^line \d+$/)
            .filter(isText)
            .map(({ fontSize }) => fontSize / size)
    }),
  "contact-photo-ratio": (layers: readonly Layer[]) =>
    people(layers).flatMap((person) => {
      const size = nameSize(layers, person)
      return size === undefined ? [] : partOf(layers, person, /^face$/).map(({ box }) => box.h / size)
    }),
}
