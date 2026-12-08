import { isText, type Layer, type TextLayer } from "../../../../testing/layers.js"

const named = (layers: readonly Layer[], name: string): readonly TextLayer[] =>
  layers.filter(isText).filter((layer) => layer.name === name)

export const customerQuote = {
  "customer-quote-size": (layers: readonly Layer[]) => named(layers, "Quote words").map(({ fontSize }) => fontSize),
  "customer-quote-words": (layers: readonly Layer[]) =>
    named(layers, "Quote words").map(
      ({ chars }) => chars.split(/\s+/).filter((word) => /\p{L}|\p{N}/u.test(word)).length,
    ),
  "customer-quote-attribution-ratio": (layers: readonly Layer[]) =>
    named(layers, "Quote words").flatMap((words) =>
      named(layers, "Quote by").map((by) => by.fontSize / words.fontSize),
    ),
}
