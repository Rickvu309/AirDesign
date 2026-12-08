import { isText, type Layer } from "../../../../testing/layers.js"

const facts = (layers: readonly Layer[]) => layers.filter(isText).filter(({ name }) => name.startsWith("Fact: "))

export const profile = {
  "profile-facts": (layers: readonly Layer[]) => [facts(layers).length],
  "profile-fact-size": (layers: readonly Layer[]) => facts(layers).map(({ sizes }) => sizes.at(-1)!),
  "profile-label-ratio": (layers: readonly Layer[]) => facts(layers).map(({ sizes }) => sizes[0]! / sizes.at(-1)!),
}
