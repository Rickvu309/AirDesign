import { expect, it } from "vitest"

import { brandImage, brandQuery } from "./logo-wire.js"

it("reads a brand as a domain when it has one, else as a name", () => {
  expect(brandQuery("https://www.Stripe.com/pricing")).toEqual({
    key: "domain:stripe.com",
    domain: "stripe.com",
    word: "stripe",
  })
  expect(brandQuery("info.cern.ch")).toEqual({
    key: "domain:info.cern.ch",
    domain: "info.cern.ch",
    word: "infocernch",
    deeper: true,
  })
  expect(brandQuery("  Home Depot ")).toEqual({ key: "name:homedepot", word: "homedepot" })
  expect(brandQuery("Trigger.dev")).toEqual({ key: "domain:trigger.dev", domain: "trigger.dev", word: "trigger" })
  expect(brandQuery("bbc.co.uk")?.word).toBe("bbc")
  expect(brandQuery("   ")).toBeUndefined()
  expect(brandQuery("!!!")).toBeUndefined()
  expect(brandQuery("a".repeat(101))).toBeUndefined()
})

it("reads brand: names and nothing else", () => {
  expect(brandImage("brand:github.com")?.domain).toBe("github.com")
  expect(brandImage("brand:")).toBeUndefined()
  expect(brandImage("https://github.com/logo.png")).toBeUndefined()
})
