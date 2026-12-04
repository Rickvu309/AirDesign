import { readFileSync } from "node:fs"

import { brandQuery } from "@airdesign/catalog"
import { acceptedMedia } from "@airdesign/doom"
import { expect, it } from "vitest"

import { bundledBrands, bundledSet } from "./logo-set.js"

type Entry = { readonly group: string; readonly domain: string; readonly name: string; readonly expect: string }

const corpus = (
  JSON.parse(readFileSync(new URL("./logo-corpus.json", import.meta.url), "utf8")) as {
    readonly domains: readonly Entry[]
  }
).domains
const wordOf = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, "")
const firstFor = (domain: string) => bundledBrands(bundledSet(), brandQuery(domain)!)[0]

it("finds every major brand in Corpus 2 in the bundled set, by domain, with no network", () => {
  const majors = corpus.filter((entry) => entry.group === "major")
  expect(majors).toHaveLength(15)
  for (const entry of majors) {
    const brand = firstFor(entry.domain)
    const named = brand?.words.includes(wordOf(entry.name)) === true || brand?.domains.includes(entry.domain) === true
    expect(named, entry.domain).toBe(true)
    const [logo] = brand!.logos
    expect(typeof acceptedMedia(new TextEncoder().encode(logo!.svg)), entry.domain).toBe("object")
  }
})

it("finds nothing bundled for the nonexistent and favicon-only domains", () => {
  for (const entry of corpus.filter((each) => each.expect === "none"))
    expect(firstFor(entry.domain), entry.domain).toBeUndefined()
})
