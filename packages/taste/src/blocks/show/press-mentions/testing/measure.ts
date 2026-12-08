import { isText, type Layer } from "../../../../testing/layers.js"

const lines = (layers: readonly Layer[]) => layers.filter(isText).filter(({ name }) => /^Mention: .+ line$/.test(name))

const wordsIn = (said: string) => said.split(/\s+/).filter((word) => /\p{L}|\p{N}/u.test(word)).length

export const pressMentions = {
  "press-mentions-items": (layers: readonly Layer[]) => [
    layers.filter(({ name }) => /^Mention: .+ masthead logo (mark|name)$/.test(name)).length,
  ],
  "press-mentions-line-size": (layers: readonly Layer[]) => lines(layers).map(({ fontSize }) => fontSize),
  "press-mentions-words": (layers: readonly Layer[]) => lines(layers).map(({ chars }) => wordsIn(chars)),
}
