import { products } from "@airdesign/doom"
import { expect, it } from "vitest"

import { deckRoutes, doomRoutes, offeredProducts, productDefaults, readCreateDeck } from "./index.js"

it("holds one row of defaults per product, and Air Deck's says what the app does today", () => {
  expect(Object.keys(productDefaults)).toEqual([...products])
  expect(productDefaults.deck).toEqual({
    formats: ["wide", "standard"],
    outputs: ["pdf", "pptx", "png"],
    present: true,
    templateImages: false,
  })
})

it("lets a caller make a page, and refuses a word that names no product", () => {
  const { read } = doomRoutes.create
  expect(read({ deck: "a1" })).toEqual({ ok: true, deck: "a1" })
  expect(read({ deck: "a1", product: "page" })).toEqual({ ok: true, deck: "a1", product: "page" })
  expect(read({ deck: "a1", product: "poster" })).toMatchObject({ ok: false })
})

it("reads a film but offers it to nobody yet, neither a person nor an agent", () => {
  expect(offeredProducts).toEqual(["deck", "page"])
  expect(productDefaults.motion).toEqual({
    formats: ["wide", "tall", "square"],
    outputs: [],
    present: false,
    templateImages: true,
  })
  expect(readCreateDeck({ product: "motion" })).toMatchObject({ ok: false, field: "product", form: "deck, page" })
})

it("gives a page its own named sizes", () => {
  expect(productDefaults.page.formats).toEqual(["portrait", "square", "story", "a4", "poster"])
  expect(productDefaults.deck.formats).toEqual(["wide", "standard"])
})

it("lets a page leave as a PDF or a PNG, and never presents it", () => {
  expect(productDefaults.page).toMatchObject({ outputs: ["pdf", "png"], present: false, templateImages: false })
  expect(productDefaults["deck"].outputs).toEqual(["pdf", "pptx", "png"])
})

it("lets an agent make a page in a named size or its own, and a deck in its own size", () => {
  for (const format of productDefaults.page.formats)
    expect(readCreateDeck({ product: "page", format })).toMatchObject({ ok: true, product: "page", format })
  const size = { w: 820, h: 312 }
  expect(readCreateDeck({ product: "page", size })).toMatchObject({ ok: true, product: "page", size })
  expect(readCreateDeck({ size })).toMatchObject({ ok: true, size })
  expect(readCreateDeck({})).toEqual({ ok: true })
})

const pixels = "{ w, h } in whole pixels."
const pageForm = "portrait, square, story, a4, poster"
const templateNote =
  "A template brings its own product, style and size: send template without product, style, format or size."

it.each([
  [{ product: "poster" }, { field: "product", fault: "form", form: "deck, page" }],
  [
    { format: "portrait" },
    { field: "format", form: 'wide, standard for a deck. portrait is a page: add product: "page".' },
  ],
  [{ format: "letter" }, { field: "format", form: "wide, standard" }],
  [{ format: 3 }, { field: "format", form: "wide, standard" }],
  [
    { product: "deck", format: "a4" },
    { field: "format", form: "wide, standard" },
  ],
  [
    { product: "page", format: "wide" },
    { field: "format", form: pageForm },
  ],
  [{ size: { w: 1080.5, h: 1080 } }, { field: "size", form: pixels }],
  [{ size: { w: 0, h: 1080 } }, { field: "size", form: `${pixels} A number from 1 to 100000.` }],
  [{ size: { w: 1080, h: 100_001 } }, { field: "size", form: `${pixels} A number from 1 to 100000.` }],
  [{ size: null }, { field: "size", form: `${pixels} An object.` }],
  [
    { product: "page", format: "a4", size: { w: 100, h: 100 } },
    { field: "size", note: "Send format or size, not both." },
  ],
  [
    { template: "tabc123", product: "page" },
    { field: "product", note: templateNote },
  ],
  [
    { template: "tabc123", size: { w: 100, h: 100 } },
    { field: "size", note: templateNote },
  ],
])("refuses %j and says what to send", (asked, refusal) => {
  expect(readCreateDeck(asked)).toMatchObject({ ok: false, refusal: "field", ...refusal })
})

it("reads each listed file's product, and a list from before products", () => {
  const row = { deck: "a1", name: "Board", edited: "now", created: "now", doom: { rev: 1 } }
  const answer = (listed: object) => ({ ok: true, account: { email: "a@example.com" }, decks: [listed], trash: [] })
  expect(deckRoutes.list.result(answer({ ...row, product: "page" }))).toMatchObject({ decks: [{ product: "page" }] })
  expect(deckRoutes.list.result(answer({ ...row, product: "motion" }))).toMatchObject({ ok: true })
  expect(deckRoutes.list.result(answer(row))).toMatchObject({ ok: true })
  expect(deckRoutes.list.result(answer({ ...row, product: 1 }))).toEqual({ ok: false, refusal: "payload" })
})
