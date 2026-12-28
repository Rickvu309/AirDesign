import type { DeckStart } from "@airdesign/agent"
import { type FileFormat, productDefaults } from "@airdesign/catalog"
import { orderKeyBetween } from "@airdesign/doom"
import * as doom from "@airdesign/doom"
import { newDeckTheme, placementRules, productFormats, productStarts, startRules } from "@airdesign/taste"

export const startIds = {
  deck: doom.nodeId("s:1"),
  row: doom.nodeId("s:2"),
  slide: doom.nodeId("s:3"),
  title: doom.nodeId("s:4"),
  subtitle: doom.nodeId("s:5"),
} as const

export const startAuthor: doom.Author = { kind: "person", id: "airdesign" }

export function readStart({
  product = "deck",
  format: asked,
}: {
  readonly product?: doom.Product | undefined
  readonly format?: string | undefined
}) {
  if (asked === undefined) return { ok: true, start: { product } } as const
  const own: readonly FileFormat[] = productDefaults[product].formats
  const format = own.find((known) => known === asked)
  return format === undefined
    ? ({ ok: false, refusal: "field", field: "format", fault: "form", form: own.join(", ") } as const)
    : ({ ok: true, start: { product, format } } as const)
}

function formatSize(product: doom.Product, format: FileFormat = productDefaults[product].formats[0]): doom.ProductSize {
  if (product === "motion") return { ...doom.shapeSizes[format as doom.FilmShape], product }
  const own = productFormats[product].find((known) => known.name === format)
  if (own === undefined) throw new Error(`a ${product} has no format named ${format}`)
  return own.size
}

export function startEdit({
  product = "deck",
  name = startRules.deckName[product],
  theme = newDeckTheme,
  format,
  size: asked,
}: DeckStart = {}): doom.Edit {
  const size = asked === undefined ? formatSize(product, format) : { ...asked, product }
  const { first: start } = productStarts[product]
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
      { node: deck, prop: "nameFollows", value: name === startRules.deckName[product] },
      { node: deck, prop: "theme", value: theme },
      ...doom.sizeWrites(deck, size),
      ...create(row, "slideRow", deck),
      ...create(first_, "slide", row),
      { node: first_, prop: "name", value: start.name },
      ...start.writes(first_, minter, size, startRules, placementRules.defaults(theme, size)),
    ],
  }
}
