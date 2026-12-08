import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"
import { test } from "node:test"
import { allowlist, indexFolder, packs, paintFolder, sources } from "./icon-packs.mjs"
import { iconProblems } from "./icon-svg.mjs"

const paintOf = (pack) => JSON.parse(fs.readFileSync(path.join(paintFolder, `${pack}.json`), "utf8"))
const attribution = JSON.parse(fs.readFileSync(path.join(paintFolder, "attribution.json"), "utf8"))

test("the allowlist, the paint data and the name index name the same icons", async () => {
  for (const pack of packs) {
    const listed = allowlist(pack)
    const painted = Object.keys(paintOf(pack)).map((slug) => `${pack}/${slug}`)
    const indexed = (await import(path.join(indexFolder, `${pack}.ts`)))[pack]
    assert.deepEqual(
      painted,
      listed.map(({ name }) => name),
      pack,
    )
    assert.deepEqual(
      indexed,
      listed.map(({ name, label, words }) => ({ name, label, words })),
      pack,
    )
    for (const { name, label, words } of listed) {
      assert.match(name, /^[a-z0-9-]+\/[a-z0-9-]+$/, name)
      assert.ok(name.length <= 80, name)
      assert.ok(typeof label === "string" && label.length > 0, name)
      assert.ok(Array.isArray(words) && words.length > 0 && words.every((word) => word === word.toLowerCase()), name)
    }
  }
})

test("every compiled icon is safe, closed over its own ids, and starts its viewBox at 0 0", () => {
  for (const pack of packs)
    for (const [slug, icon] of Object.entries(paintOf(pack)))
      assert.deepEqual(iconProblems(icon), [], `${pack}/${slug}`)
})

test("every pack records where its icons came from, under which terms, and how many it holds", () => {
  const pinned = sources()
  assert.deepEqual(Object.keys(attribution), packs)
  for (const pack of packs) {
    const listed = allowlist(pack)
    assert.equal(attribution[pack].icons, listed.length, pack)
    assert.deepEqual(
      attribution[pack].sources.map(({ name }) => name),
      [...new Set(listed.map(({ source }) => source))].sort(),
      pack,
    )
    for (const source of attribution[pack].sources) {
      const pin = pinned[source.name]
      assert.ok(source.terms.length > 0 && source.terms === pin.terms, source.name)
      assert.ok(source.sha256 ?? source.integrity ?? source.commit, source.name)
      assert.equal(source.sha256 ?? source.integrity ?? source.commit, pin.sha256 ?? pin.integrity ?? pin.commit)
    }
  }
})
