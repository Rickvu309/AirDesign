import { describe, expect, it } from "vitest"
import { addressOf, addressRead } from "./deck-address"

describe("addressRead", () => {
  it("reads the layout and the query from the search part of the address", () => {
    expect(addressRead("?view=list&q=atlas")).toEqual({ list: true, query: "atlas", product: undefined })
    expect(addressRead("")).toEqual({ list: false, query: "", product: undefined })
    expect(addressRead("?view=grid")).toEqual({ list: false, query: "", product: undefined })
  })

  it("reads an encoded query back the way it was typed", () => {
    expect(addressRead("?q=Q3%20%26%20Q4%20%E2%80%94%20plan").query).toBe("Q3 & Q4 — plan")
  })
})

describe("a chosen product", () => {
  it("is kept in the address and read back", () => {
    const address = { list: true, query: "atlas", product: "page" } as const
    expect(addressOf("/all", address)).toBe("/all?view=list&product=page&q=atlas")
    expect(addressRead("?view=list&product=page&q=atlas")).toEqual(address)
  })

  it("is none when the address names no product AirDesign makes", () => {
    expect(addressRead("?product=film").product).toBeUndefined()
  })
})

describe("addressOf", () => {
  it("leaves the path bare when there is nothing to keep", () => {
    expect(addressOf("/all", { list: false, query: "", product: undefined })).toBe("/all")
  })

  it("keeps the layout before the query", () => {
    expect(addressOf("/", { list: true, query: "another", product: undefined })).toBe("/?view=list&q=another")
  })

  it("encodes what was typed so a reload reads it back", () => {
    const query = "Q3 & Q4 — plan"
    expect(addressRead(addressOf("/", { list: false, query, product: undefined }).slice(1)).query).toBe(query)
  })
})
