import { productDefaults, type SlideFormat } from "@airdesign/catalog"
import { orderKeyBetween } from "@airdesign/doom"
import * as doom from "@airdesign/doom"
import { formats, newDeckTheme, placementRules, startRules, titleSlideWrites } from "@airdesign/taste"

export const startIds = {
  deck: doom.nodeId("s:1"),
  row: doom.nodeId("s:2"),
  slide: doom.nodeId("s:3"),
  title: doom.nodeId("s:4"),
  subtitle: doom.nodeId("s:5"),
} as const

export const startAuthor: doom.Author = { kind: "person", id: "airdesign" }

export type DeckStart = {
  readonly name?: string
  readonly theme?: doom.Theme
  readonly format?: SlideFormat
  readonly product?: doom.Product
}

export function startEdit({
  name = startRules.deckName,
  theme = newDeckTheme,
  product = "deck",
  format = productDefaults[product].formats[0],
}: DeckStart = {}): doom.Edit {
  const slide = formats.find((known) => known.name === format)!.size
  const first = orderKeyBetween(null, null)
  const create = (node: doom.NodeId, type: string, parent: doom.NodeId | undefined) => [
    { node, prop: "type" as const, value: type },
    ...(parent === undefined ? [] : [{ node, prop: "parent" as const, value: { id: parent, at: first } }]),
  ]
  const { deck, row, slide: first_, title, subtitle } = startIds
  const ids = [title, subtitle]
  const minter = () => ids.shift() as doom.NodeId
  return {
    once: "start",
    author: startAuthor,
    writes: [
      ...create(deck, "deck", undefined),
      { node: deck, prop: "name", value: name },
      { node: deck, prop: "nameFollows", value: name === startRules.deckName },
      { node: deck, prop: "theme", value: theme },
      { node: deck, prop: "size", value: slide },
      ...(product === "deck" ? [] : [{ node: deck, prop: "product" as const, value: product }]),
      ...create(row, "slideRow", deck),
      ...create(first_, "slide", row),
      { node: first_, prop: "name", value: "Title" },
      ...titleSlideWrites(first_, minter, slide, startRules, placementRules.defaults(theme, slide)),
    ],
  }
}
