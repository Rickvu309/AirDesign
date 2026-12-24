import { products } from "@airdesign/doom"
import { expect, it } from "vitest"

import { deckRoutes, doomRoutes, productDefaults, readCreateDeck } from "./index.js"

it("holds one row of defaults per product, and Air Deck's says what the app does today", () => {
  expect(Object.keys(productDefaults)).toEqual([...products])
  expect(productDefaults.deck).toEqual({
    formats: ["wide", "standard"],
    outputs: ["pdf", "pptx", "png"],
    present: true,
  })
})

it("lets a caller make a page, and refuses a word that names no product", () => {
  const { read } = doomRoutes.create
  expect(read({ deck: "a1" })).toEqual({ ok: true, deck: "a1" })
  expect(read({ deck: "a1", product: "page" })).toEqual({ ok: true, deck: "a1", product: "page" })
  expect(read({ deck: "a1", product: "poster" })).toMatchObject({ ok: false })
})

it("gives a page its own named sizes", () => {
  expect(productDefaults.page.formats).toEqual(["a4", "poster", "square", "portrait", "story"])
  expect(productDefaults.deck.formats).toEqual(["wide", "standard"])
})

it("lets a page leave as a PDF or a PNG, and never presents it", () => {
  expect(productDefaults.page).toMatchObject({ outputs: ["pdf", "png"], present: false })
  expect(productDefaults["deck"].outputs).toEqual(["pdf", "pptx", "png"])
})

it("offers an agent no product when it makes a deck", () => {
  expect(Object.keys(readCreateDeck.input.shape)).not.toContain("product")
  expect(readCreateDeck({ product: "page" })).toMatchObject({ ok: false })
})

it("reads each listed file's product, and a list from before products", () => {
  const row = { deck: "a1", name: "Board", edited: "now", created: "now", doom: { rev: 1 } }
  const answer = (listed: object) => ({ ok: true, account: { email: "a@example.com" }, decks: [listed], trash: [] })
  expect(deckRoutes.list.result(answer({ ...row, product: "page" }))).toMatchObject({ decks: [{ product: "page" }] })
  expect(deckRoutes.list.result(answer(row))).toMatchObject({ ok: true })
  expect(deckRoutes.list.result(answer({ ...row, product: 1 }))).toEqual({ ok: false, refusal: "payload" })
})
