import { productDefaults } from "@airdesign/catalog"
import { expect, it } from "vitest"
import { newFilePath, newFileStart } from "./new-file"

it("keeps a new deck's address bare", () => {
  expect(newFilePath({ product: "deck" })).toBe("/s")
  expect(newFileStart("")).toEqual({ product: "deck" })
})

it("reads back each page size it writes", () => {
  expect(newFilePath({ product: "page", format: "portrait" })).toBe("/s?product=page&format=portrait")
  for (const format of productDefaults.page.formats) {
    const { search } = new URL(newFilePath({ product: "page", format }), "http://localhost")
    expect(newFileStart(search)).toEqual({ product: "page", format })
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
  "makes a Portrait page from %s",
  (search) => expect(newFileStart(search)).toEqual({ product: "page", format: "portrait" }),
)

it("writes Portrait for a page with no size or a deck's size", () => {
  expect(newFilePath({ product: "page" })).toBe("/s?product=page&format=portrait")
  expect(newFilePath({ product: "page", format: "wide" })).toBe("/s?product=page&format=portrait")
})
