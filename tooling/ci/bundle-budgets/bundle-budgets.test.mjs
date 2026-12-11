import assert from "node:assert/strict"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import test from "node:test"
import { fileURLToPath } from "node:url"
import { gzipSync } from "node:zlib"
import { checkSteps } from "../../check/check-steps.mjs"
import {
  budgets,
  buildModeFault,
  deckViewGzip,
  largestGrowth,
  moduleSizes,
  sourceSizes,
  raisedBudgets,
  raisedLines,
  raisedSource,
  reachesWebBuild,
  sharedChunkCount,
  verdictLines,
} from "./bundle-budgets.mjs"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..")

const dist = (files) => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "bundle-budgets-"))
  fs.mkdirSync(path.join(folder, "assets"))
  for (const [name, text] of Object.entries(files)) fs.writeFileSync(path.join(folder, name), text)
  return folder
}

test("the deck view measure is the gzip of each script the deck view page loads, the bytes CI's browser spec counts", () => {
  const entry = "export const a = 1;".repeat(40)
  const shared = "export const b = 2;".repeat(40)
  const folder = dist({
    "deck-view.html": '<script src="/assets/deck-view-AAAAAAAA.js"></script><link href="/assets/dist-BBBBBBBB.js">',
    "assets/deck-view-AAAAAAAA.js": entry,
    "assets/dist-BBBBBBBB.js": shared,
    "assets/block-kpi-CCCCCCCC.js": "x",
    "assets/other-DDDDDDDD.js": "y",
  })
  const expected = gzipSync(entry, { level: 9 }).length + gzipSync(shared, { level: 9 }).length
  assert.deepEqual(deckViewGzip(folder), { total: expected, files: 2 })
  assert.equal(sharedChunkCount(folder), 2)
})

test("a miss names the number, the limit, the bytes over, what grew against main and the command that raises the budget", () => {
  const { lines, over } = verdictLines({
    gzip: { total: 251_600, files: 10 },
    chunks: 2_124,
    limits: { deckViewGzip: 251_586, sharedChunks: 2_123 },
    growth: largestGrowth(
      { "packages/catalog/dist/routes.js": 900, "apps/web/src/deck-view/main.tsx": 120, same: 5 },
      { "packages/catalog/dist/routes.js": 300, "apps/web/src/deck-view/main.tsx": 100, same: 5, gone: 50 },
    ),
    base: "origin/main's 4cfeab0bdb",
  })
  assert.equal(over, true)
  assert.deepEqual(lines, [
    "deck view entry: 251600 bytes gzip in 10 files, limit 251586",
    "shared chunks: 2124, limit 2123",
    "the deck view entry is 14 bytes gzip over its budget of 251,586",
    "the web build has 1 more shared chunk than its cap of 2123: fold a new file into an existing file of its pack",
    "largest growth against origin/main's 4cfeab0bdb, raw bytes before gzip:",
    "  +600 packages/catalog/dist/routes.js",
    "  +20 apps/web/src/deck-view/main.tsx",
    "When the growth is meant, run pnpm bundle-budgets --raise, which writes these numbers into tooling/ci/bundle-budgets/bundle-budgets.mjs, and say why in the commit. Otherwise shrink what grew.",
  ])
})

test("within both budgets the measure passes and says so", () => {
  const { over, lines } = verdictLines({
    gzip: { total: budgets.deckViewGzip, files: 10 },
    chunks: budgets.sharedChunks,
  })
  assert.equal(over, false)
  assert.match(lines.at(-1), /within both/)
})

test("raising writes the measured number of the budget that failed, keeps the other, never lowers one and says what moved", () => {
  const source = fs.readFileSync(path.join(root, "tooling/ci/bundle-budgets/bundle-budgets.mjs"), "utf8")
  const raised = raisedBudgets({ gzip: { total: budgets.deckViewGzip + 7 }, chunks: budgets.sharedChunks - 4 })
  const written = raisedSource(source, raised)
  assert.match(written, new RegExp(`deckViewGzip: ${String(budgets.deckViewGzip + 7)}\\b`))
  assert.match(written, new RegExp(`sharedChunks: ${String(budgets.sharedChunks)}\\b`))
  assert.deepEqual(raisedLines(raised), [
    `deckViewGzip: ${String(budgets.deckViewGzip)} -> ${String(budgets.deckViewGzip + 7)}`,
    "wrote into tooling/ci/bundle-budgets/bundle-budgets.mjs; say why in the commit",
  ])
  assert.deepEqual(raisedLines(raisedBudgets({ gzip: { total: 1 }, chunks: 1 })), [
    "both budgets hold: nothing to raise",
  ])
})

test("a build made with a development NODE_ENV is refused, since it measures about 63 KB more than CI's", () => {
  assert.equal(buildModeFault({}), undefined)
  assert.equal(buildModeFault({ NODE_ENV: "production" }), undefined)
  assert.match(buildModeFault({ NODE_ENV: "development" }) ?? "", /unset NODE_ENV/)
})

test("the gate measures right after its own build when the diff reaches the web build, and pays nothing otherwise", () => {
  const lanes = (packages, changed = []) =>
    checkSteps.affectedGateStages({ packages, tests: [], tooling: [], changed }).flat().filter(Array.isArray)
  const measured = (packages, changed) =>
    lanes(packages, changed).some(
      (entry) => Array.isArray(entry[0]) && entry[0][0] === "build" && entry[1]?.[0] === "bundle-budgets",
    )
  assert.equal(measured(["packages/catalog"]), true)
  assert.equal(measured(["apps/web"]), true)
  assert.equal(measured(["packages/fonts"]), true)
  assert.equal(measured(["apps/api"]), false)
  assert.equal(measured(["packages/oauth"]), false)
  assert.equal(measured([]), false)
  assert.equal(measured([], ["pnpm-lock.yaml"]), true)
  assert.equal(measured(["apps/api"], ["apps/api/package.json", "pnpm-lock.yaml"]), true)
  assert.equal(measured([], ["package.json"]), true)
  assert.equal(measured([], ["docs/glossary.md"]), false)
  assert.equal(reachesWebBuild(root, ["apps/site"]), false)
})

test("what grew is read from the source maps every build writes, so a base built before this measure is compared too", () => {
  const code = "abcdefghij\nklmno"
  const map = {
    version: 3,
    sources: ["../../packages/catalog/src/a.ts", "../src/b.ts"],
    mappings: "AAAA,KCAA;AAAA",
    names: [],
  }
  assert.deepEqual(sourceSizes(code, map), { "../../packages/catalog/src/a.ts": 5, "../src/b.ts": 10 })
  const folder = dist({
    "deck-view.html": '<script src="/assets/deck-view-AAAAAAAA.js"></script>',
    "assets/deck-view-AAAAAAAA.js": code,
    "assets/deck-view-AAAAAAAA.js.map": JSON.stringify(map),
  })
  assert.deepEqual(moduleSizes(folder, path.dirname(folder)), {
    [`${path.basename(folder)}/src/b.ts`]: 10,
    "packages/catalog/src/a.ts": 5,
  })
})
