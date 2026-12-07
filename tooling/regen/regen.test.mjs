import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import path from "node:path"
import { test } from "node:test"
import { RegenError } from "./engine.mjs"
import { parseArguments, regen } from "./regen.mjs"

const entry = path.join(import.meta.dirname, "regen.mjs")

const world = () => {
  const state = { stale: true, writes: 0 }
  const table = [
    {
      name: "page",
      writes: ["docs/page.md"],
      inputs: ["src/**"],
      command: ["make", "page"],
      safe: true,
      stale: () => (state.stale ? [{ file: "docs/page.md", why: "behind" }] : []),
      fix: () => {
        state.stale = false
        state.writes += 1
      },
    },
    {
      name: "other",
      writes: ["docs/other.md"],
      inputs: ["lib/**"],
      command: ["make", "other"],
      safe: true,
      stale: () => [],
      fix: () => {},
    },
  ]
  return { state, table }
}

const context = (changed) => ({ root: ".", changed: () => changed, baseCommit: () => "base" })

test("the words are parsed, and a wrong one is refused with the usage", () => {
  assert.deepEqual(parseArguments(["--check", "--json"]), { base: "origin/main", check: true, json: true })
  assert.deepEqual(parseArguments(["--only", "page", "--dry-run", "--base", "v1"]), {
    base: "v1",
    only: "page",
    dryRun: true,
  })
  assert.throws(() => parseArguments(["--nope"]), RegenError)
  assert.throws(() => parseArguments(["--only"]), /--only needs a value/)
  assert.throws(() => parseArguments(["--check", "--dry-run"]), /already writes nothing/)
})

test("--check exits 1 and names the stale file and its command, and writes nothing", async () => {
  const { state, table } = world()
  const { text, status } = await regen({ root: ".", argv: ["--check"], table, context: context([]) })
  assert.equal(status, 1)
  assert.equal(text, "stale    docs/page.md  behind\n         fix: make page\nregen --check: 1 stale, 1 fresh")
  assert.equal(state.writes, 0)
})

test("a plain run fixes what its changed inputs made stale, then a second run and --check are clean", async () => {
  const { state, table } = world()
  const changed = context(["src/a.ts"])
  const first = await regen({ root: ".", argv: [], table, context: changed })
  assert.equal(first.status, 0)
  assert.match(
    first.text,
    /^fixed {4}docs\/page\.md {2}behind {2}\(make page\)\nregen run: 1 fixed, 0 fresh, 1 skipped, inputs unchanged$/,
  )
  const second = await regen({ root: ".", argv: [], table, context: changed })
  assert.equal(second.text, "regen run: 1 fresh, 1 skipped, inputs unchanged")
  assert.equal(second.status, 0)
  assert.equal(state.writes, 1)
  assert.equal((await regen({ root: ".", argv: ["--check"], table, context: changed })).status, 0)
})

test("a run with no changed input skips the generators and leaves the stale file alone", async () => {
  const { state, table } = world()
  const { text, status } = await regen({ root: ".", argv: [], table, context: context(["lib/x.ts"]) })
  assert.equal(status, 0)
  assert.equal(text, "regen run: 1 fresh, 1 skipped, inputs unchanged")
  assert.equal(state.writes, 0)
})

test("--dry-run lists what a run would fix and writes nothing", async () => {
  const { state, table } = world()
  const { status, text } = await regen({ root: ".", argv: ["--dry-run"], table, context: context(["src/a.ts"]) })
  assert.equal(status, 1)
  assert.match(text, /regen --dry-run: 1 stale/)
  assert.equal(state.writes, 0)
})

test("--only runs one generator whatever changed, and --all runs them all", async () => {
  const { state, table } = world()
  await regen({ root: ".", argv: ["--only", "page"], table, context: context([]) })
  assert.equal(state.writes, 1)
  const all = await regen({ root: ".", argv: ["--all"], table, context: context([]) })
  assert.equal(all.text, "regen run: 2 fresh")
})

test("--json answers one line a machine can read", async () => {
  const { table } = world()
  const { text } = await regen({ root: ".", argv: ["--check", "--json"], table, context: context([]) })
  const answer = JSON.parse(text)
  assert.equal(answer.status, 1)
  assert.deepEqual(answer.entries, [
    { generator: "page", status: "stale", file: "docs/page.md", why: "behind", command: "make page" },
  ])
  assert.deepEqual(answer.counts, { fixed: 0, stale: 1, decision: 0, failed: 0, fresh: 1, skipped: 0 })
})

test("the command exits 2 with one line and no stack for a usage mistake", () => {
  const run = spawnSync(process.execPath, [entry, "--nope"], { encoding: "utf8" })
  assert.equal(run.status, 2)
  assert.equal(run.stderr.trim(), "regen: unknown argument --nope")
  const missing = spawnSync(process.execPath, [entry, "--only", "nothing"], { encoding: "utf8" })
  assert.equal(missing.status, 2)
  assert.match(missing.stderr, /^regen: no generator named nothing\. Names: /)
  assert.doesNotMatch(missing.stderr, /\n\s+at /)
})
