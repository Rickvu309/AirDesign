import assert from "node:assert/strict"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { test } from "node:test"
import { generators } from "./generators.mjs"
import { versionFile } from "./product-version.mjs"

const generator = generators.find(({ name }) => name === "product-version")

const repo = (version, written) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "regen-version-"))
  fs.writeFileSync(path.join(root, "package.json"), JSON.stringify({ name: "airdesign", version }))
  if (written !== undefined) {
    fs.mkdirSync(path.dirname(path.join(root, versionFile)), { recursive: true })
    fs.writeFileSync(path.join(root, versionFile), written)
  }
  return root
}

test("the product version is derived from the root package.json alone, safely, and paired with the unit tests", () => {
  assert.deepEqual(
    [generator.inputs, generator.writes, generator.safe, generator.check],
    [["package.json"], [versionFile], true, "unit-tests"],
  )
})

test("a missing or older catalog version is stale, and a fix writes the root's number", () => {
  const missing = repo("0.2.0")
  assert.deepEqual(generator.stale({ root: missing }), [{ file: versionFile, why: "is missing" }])
  const older = repo("0.2.0", 'export const productVersion = "0.1.0"\n')
  assert.deepEqual(generator.stale({ root: older }), [{ file: versionFile, why: "does not say 0.2.0" }])
  generator.fix({ root: older })
  assert.equal(fs.readFileSync(path.join(older, versionFile), "utf8"), 'export const productVersion = "0.2.0"\n')
  assert.deepEqual(generator.stale({ root: older }), [])
})

test("the committed catalog version matches the root package.json", () => {
  assert.deepEqual(generator.stale({ root: path.resolve(import.meta.dirname, "../..") }), [])
})
