import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { hashNames, nameFinder, namesFirm, scanNames } from "./firm-names.mjs"

const planted = hashNames(["# a note", "northwind", "acme partners & co", "Qx", "fab.co"], "test salt")
const find = nameFinder(planted)
const named = (text) => find("deck.md", text).map((fault) => fault.split('"')[1])

assert.deepEqual(named("As Northwind does, and as NORTHWIND did."), ["Northwind", "NORTHWIND"])
assert.deepEqual(named("A chart in the Acme-\nPartners & Co style"), ["Acme- Partners & Co"])
assert.deepEqual(named("acme partners co"), ["acme partners co"])
assert.deepEqual(named("Qx said, then qx and QX"), ["Qx"])
assert.deepEqual(named("see fab.co and fab-co and fabco"), ["fab.co", "fab-co"])
assert.deepEqual(named("a northwind_style id"), ["northwind"])
assert.deepEqual(named("northwinds, acme partners alone, northwindStyle"), [])
assert.equal(named("North\u200bwind, North\u00adwind, \uff2eorthwind and Northwi\u0301nd").length, 4)
assert.deepEqual(named("Caf\u00e9 na\u00efve r\u00e9sum\u00e9"), [])

const repo = mkdtempSync(path.join(tmpdir(), "firm-names-"))
execFileSync("git", ["init", "-q"], { cwd: repo })
mkdirSync(path.join(repo, "notes"))
writeFileSync(path.join(repo, "notes/northwind-deck.md"), "A dense evidence page.\n")
assert.deepEqual(scanNames(repo, planted), [
  'notes/northwind-deck.md: its name "northwind" names a consulting firm or the vendor that sells its look.',
])
rmSync(repo, { recursive: true, force: true })
assert.match(
  find("a.json", '{\n  "basis": "as Northwind does"\n}')[0],
  /^a\.json:2: "Northwind" names a consulting firm/,
)
assert.ok(!JSON.stringify(planted).includes("northwind"))

const real = nameFinder(JSON.parse(readFileSync(new URL("./firm-names.json", import.meta.url), "utf8")))
assert.deepEqual(
  real(
    "honest.ts",
    "const ey = ry * Math.sin(theta)\nmeasure: pwc-picture-size\nGrowth strategy and planning\nGoldman",
  ),
  [],
)

const titles = namesFirm()
assert.equal(titles("Draw every bar at its true length"), false)
