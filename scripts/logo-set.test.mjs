import assert from "node:assert/strict"
import fs from "node:fs"
import { test } from "node:test"
import zlib from "node:zlib"
import {
  fileBudget,
  paleHex,
  removedBrands,
  setBudget,
  setFile,
  shippedBudget,
  sources,
  sourcesFile,
} from "./logo-set.mjs"

const shipped = fs.readFileSync(setFile)
const set = JSON.parse(zlib.gunzipSync(shipped).toString("utf8"))
const credits = JSON.parse(fs.readFileSync(sourcesFile, "utf8"))
const openSets = new Set(["logos", "svgl", "simple-icons"])

test("the logo set stays small and every file keeps its source and licence", () => {
  const bytes = set.brands.flatMap((brand) => brand.logos).reduce((sum, logo) => sum + Buffer.byteLength(logo.svg), 0)
  assert.ok(bytes <= setBudget, `${bytes} bytes`)
  assert.ok(shipped.byteLength <= shippedBudget, `${shipped.byteLength} bytes gzipped`)
  for (const brand of set.brands)
    for (const logo of brand.logos) {
      assert.ok(Object.hasOwn(sources(), logo.from), `${brand.name}: ${logo.from}`)
      assert.ok(Buffer.byteLength(logo.svg) <= fileBudget, brand.name)
      assert.match(logo.svg, /^<svg[\s>]/, brand.name)
      assert.doesNotMatch(logo.svg, /<script|\bon[a-z]+=|javascript:|<foreignObject/i, brand.name)
      if (logo.from === "wikidata")
        assert.match(logo.licence, /^(public domain|pd|cc0)/i, `${brand.name}: ${logo.licence}`)
    }
})

test("brands that asked an open set to drop them come only from public-domain Commons files", () => {
  const removed = new Set(removedBrands().map(({ word }) => word))
  for (const brand of set.brands)
    if (brand.words.some((word) => removed.has(word)))
      for (const logo of brand.logos) assert.ok(!openSets.has(logo.from), `${brand.name} from ${logo.from}`)
  assert.deepEqual(credits.removed, removedBrands())
  assert.deepEqual(Object.keys(credits.sources), Object.keys(sources()))
})

test("a near-white one-colour icon paints dark so it shows on a light slide", () => {
  assert.equal(paleHex("F".repeat(6)), true)
  assert.equal(paleHex("0".repeat(6)), false)
  const tldraw = set.brands.find((brand) => brand.words.includes("tldraw"))
  const fill = /fill="#([0-9a-f]{6})"/i.exec(tldraw.logos[0].svg)?.[1]
  assert.ok(fill !== undefined && !paleHex(fill), fill)
})
