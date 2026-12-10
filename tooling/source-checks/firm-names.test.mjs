import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { hashNames, nameFinder, namesFirm } from "./firm-names.mjs"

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
