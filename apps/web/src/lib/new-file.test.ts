import { productDefaults } from "@airdesign/catalog"
import { expect, it } from "vitest"
import { autoSized, newFilePath, newFileStart } from "./new-file"

it("keeps a new deck's address bare", () => {
  expect(newFilePath({ product: "deck" })).toBe("/s")
  expect(newFileStart("")).toEqual({ product: "deck" })
})

it("reads back each size it writes", () => {
  expect(newFilePath({ product: "page", format: "portrait" })).toBe("/s?product=page&format=portrait")
  for (const product of ["deck", "page"] as const)
    for (const format of productDefaults[product].formats) {
      const { search } = new URL(newFilePath({ product, format }), "http://localhost")
      expect(newFileStart(search)).toEqual({ product, format })
    }
})

it.each([
  "?product=book",
  "?product=motion",
  "?product=motion&format=wide",
  "?format=portrait",
  "?product=",
  "?product=deck&format=a4",
  "?product=Page",
])("makes a plain deck from %s", (search) => expect(newFileStart(search)).toEqual({ product: "deck" }))

it.each(["?product=page", "?product=page&format=wide", "?product=page&format="])(
  "leaves the size of a page on Auto from %s",
  (search) => {
    expect(newFileStart(search)).toEqual({ product: "page" })
    expect(autoSized(newFileStart(search))).toBe(true)
  },
)

it("writes no size for a page on Auto or with a deck's size", () => {
  expect(newFilePath({ product: "page" })).toBe("/s?product=page")
  expect(newFilePath({ product: "page", format: "wide" })).toBe("/s?product=page")
  expect(autoSized({ product: "deck", format: "standard" })).toBe(false)
  expect(autoSized({ product: "page", format: "a4" })).toBe(false)
})
