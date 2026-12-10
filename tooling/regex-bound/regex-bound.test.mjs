import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { attackShape, ceilingFaults, faultsOf, keptBound, readBound, verdictsOf, writeBound } from "./regex-bound.mjs"
import { apiReach, isProductFile, patternKey, reachedFrom, regexSites } from "./regex-sites.mjs"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..")

const source = [
  "const a = /\\s*(.*)$/u",
  'const b = new RegExp("x+y", "gi")',
  "const c = RegExp(`^z$`)",
  "const d = new RegExp(name)",
  "const e = /k/y",
].join("\n")
assert.deepEqual(
  regexSites("packages/taste/src/x.ts", source).map((site) => [site.line, patternKey(site)]),
  [
    [1, "/\\s*(.*)$/u"],
    [2, "/x+y/i"],
    [3, "/^z$/"],
    [4, "unread new RegExp(name)"],
    [5, "/k/y"],
  ],
)

assert.equal(isProductFile("packages/taste/src/a.ts"), true)
assert.equal(isProductFile("packages/taste/src/a.test.ts"), false)
assert.equal(isProductFile("packages/taste/src/testing/a.ts"), false)
assert.equal(isProductFile("packages/doom/src/tests/a.ts"), false)
assert.equal(isProductFile("packages/doom/src/a.d.ts"), false)

const reach = apiReach(root)
assert.ok(reach.includes("apps/api/src/"))
assert.ok(reach.includes("packages/taste/src/"))
assert.ok(!reach.includes("packages/live/src/"))

const lint = JSON.parse(readFileSync(path.join(root, "tooling/oxlint-plugin-airdesign/oxlintrc.json"), "utf8"))
const linted = lint.overrides.find((entry) => entry.rules["regexp/no-super-linear-backtracking"] === "error").files
assert.deepEqual(
  [...linted].sort(),
  reach.map((folder) => `**/${folder}**`).sort(),
  "the regexp lint covers exactly the folders the API reaches; set its files in oxlintrc.json to the list above",
)

const reached = reachedFrom(["apps/api/src/"])
const sites = [
  { file: "apps/api/src/a.ts", line: 3, source: "\\s*(.*)$", flags: "" },
  { file: "apps/api/src/b.ts", line: 4, source: "=+$", flags: "" },
  { file: "apps/web/src/c.ts", line: 5, source: "\\d+$", flags: "" },
  { file: "apps/web/src/d.ts", line: 6, source: "(a|a)*$", flags: "" },
]
const verdicts = {
  "/\\s*(.*)$/": "polynomial",
  "/=+$/": "polynomial",
  "/\\d+$/": "polynomial",
  "/(a|a)*$/": "exponential",
}
assert.deepEqual(
  faultsOf({ sites, verdicts, reached, held: { "apps/api/src/b.ts": ["/=+$/"] } }).map((fault) => fault.where),
  ["apps/api/src/a.ts:3 /\\s*(.*)$/", "apps/web/src/d.ts:6 /(a|a)*$/"],
)
assert.deepEqual(
  faultsOf({
    sites,
    verdicts: { ...verdicts, "/(a|a)*$/": "safe" },
    reached,
    held: { "apps/api/src/a.ts": ["/\\s*(.*)$/"], "apps/api/src/b.ts": ["/=+$/"] },
  }),
  [],
)

assert.deepEqual(ceilingFaults({ "a.ts": ["/x/"] }, { "a.ts": ["/x/", "/y/"] }), [])
assert.equal(ceilingFaults({ "a.ts": ["/x/"], "b.ts": ["/z/"] }, { "a.ts": ["/x/"] }).length, 1)
assert.deepEqual(ceilingFaults({ "b.ts": ["/z/"] }, undefined), [])

assert.deepEqual(
  keptBound({
    sites: sites.slice(0, 2),
    verdicts: { ...verdicts, "/=+$/": "safe", "/gone/": "safe" },
    reached,
    held: { "apps/api/src/a.ts": ["/\\s*(.*)$/"], "apps/api/src/b.ts": ["/=+$/"] },
  }),
  { checked: { "/\\s*(.*)$/": "polynomial", "/=+$/": "safe" }, held: { "apps/api/src/a.ts": ["/\\s*(.*)$/"] } },
)

const written = readBound(
  writeBound({ checked: { "/b/": "safe", "/a/": "polynomial" }, held: { "x.ts": ["/b/", "/a/"] } }),
)
assert.deepEqual(Object.keys(written.checked), ["/a/", "/b/"])
assert.deepEqual(written.held["x.ts"], ["/a/", "/b/"])

assert.equal(
  attackShape({ pumps: [{ prefix: "<!--", pump: "--><!--»" }], suffix: "" }),
  '"<!--", then "--><!--»" repeated',
)
assert.equal(attackShape({ pumps: [{ prefix: "", pump: "a" }], suffix: "\u0000" }), '"a" repeated, then "\\u0000"')

const asked = []
const found = await verdictsOf(["/a/", "/b/"], { "/a/": "safe" }, async (key) => {
  asked.push(key)
  return { verdict: "polynomial" }
})
assert.deepEqual(asked, ["/b/"])
assert.deepEqual(found, { verdicts: { "/a/": "safe", "/b/": "polynomial" }, live: ["/b/"] })

const built = [
  'const lead = "\\\\s*"',
  "export const word = String.raw`[\\p{L}-]+`",
  "const both = `${lead}(${word})`",
  'const a = new RegExp(both, "u")',
  'const b = new RegExp(lead + "x")',
  "function f(name) { return new RegExp(`${lead}${name}`) }",
  'const units = ["kWh|W", "ms|s"].join("|")',
  'const c = new RegExp(String.raw`(\\d+)\\s?(?:${units})`, "gu")',
  'const d = new RegExp(["a", lead].join(""))',
  'const e = new RegExp(`(?:${names.join("|")})`)',
].join("\n")
assert.deepEqual(
  regexSites("packages/taste/src/y.ts", built).map((site) => [site.line, patternKey(site)]),
  [
    [4, "/\\s*([\\p{L}-]+)/u"],
    [5, "/\\s*x/"],
    [6, "unread new RegExp(`${lead}${name}`)"],
    [8, "/(\\d+)\\s?(?:kWh|W|ms|s)/u"],
    [9, "/a\\s*/"],
    [10, 'unread new RegExp(`(?:${names.join("|")})`)'],
  ],
)

assert.deepEqual(
  faultsOf({
    sites: [{ file: "apps/api/src/e.ts", line: 2, unread: "new RegExp(x)" }],
    verdicts: { "unread new RegExp(x)": "unread" },
    reached,
    held: {},
  }).map((fault) => fault.where),
  ["apps/api/src/e.ts:2 unread new RegExp(x)"],
)
assert.equal((await verdictsOf(["unread new RegExp(x)"], {})).verdicts["unread new RegExp(x)"], "unread")
