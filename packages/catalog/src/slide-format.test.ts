import { expect, it } from "vitest"
import { readCreateDeck } from "./create-wire.js"
import { readSlideFormat } from "./slide-format.js"

it("reads a slide format by its name", () => {
  expect(readSlideFormat({ format: "standard" })).toEqual({ ok: true, format: "standard" })
  expect(readSlideFormat({ format: "wide" })).toEqual({ ok: true, format: "wide" })
})

it("refuses an unknown, missing or extra slide format field", () => {
  for (const raw of [{ format: "4:3" }, {}, { format: "wide", size: 1 }, null, "wide"])
    expect(readSlideFormat(raw)).toEqual({ ok: false, refusal: "field" })
})

it("lets an agent create one deck in a slide format, and names the formats it knows when it asks for another", () => {
  expect(readCreateDeck({ format: "standard" })).toEqual({
    ok: true,
    name: undefined,
    style: undefined,
    format: "standard",
  })
  expect(readCreateDeck({ name: "Board" })).toEqual({ ok: true, name: "Board", style: undefined, format: undefined })
  expect(readCreateDeck({ format: "square" })).toEqual({
    ok: false,
    refusal: "field",
    field: "format",
    fault: "form",
    form: 'wide, standard for a deck. square is a page: add product: "page".',
  })
})
