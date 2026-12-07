import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import path from "node:path"
import { test } from "node:test"
import { execFileSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import { RegenError } from "./engine.mjs"
import { contextFor, main, parseArguments, regen } from "./regen.mjs"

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

const context = (changed) => ({ root: ".", base: "origin/main", changed: () => changed, baseCommit: () => "base" })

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
  assert.equal(
    first.text,
    [
      "fixed    docs/page.md  behind  (make page)",
      "skipped  other  inputs unchanged since origin/main",
      "regen run: 1 fixed, 0 fresh, 1 skipped",
    ].join("\n"),
  )
  const second = await regen({ root: ".", argv: [], table, context: changed })
  assert.equal(second.text, "skipped  other  inputs unchanged since origin/main\nregen run: 1 fresh, 1 skipped")
  assert.equal(second.status, 0)
  assert.equal(state.writes, 1)
  assert.equal((await regen({ root: ".", argv: ["--check"], table, context: changed })).status, 0)
})

test("a run with no changed input skips the generators and leaves the stale file alone", async () => {
  const { state, table } = world()
  const { text, status } = await regen({ root: ".", argv: [], table, context: context(["lib/x.ts"]) })
  assert.equal(status, 0)
  assert.equal(text, "skipped  page  inputs unchanged since origin/main\nregen run: 1 fresh, 1 skipped")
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

test("--json names each skipped generator with its reason", async () => {
  const { table } = world()
  const { text } = await regen({ root: ".", argv: ["--json", "--base", "v1"], table, context: context(["src/a.ts"]) })
  assert.deepEqual(JSON.parse(text).skipped, [{ generator: "other", why: "inputs unchanged since v1" }])
})

test("with --json every outcome is one JSON document on stdout and nothing else, an error included", async () => {
  const { table } = world()
  const bad = await main({ root: ".", argv: ["--json", "--nope"], table, context: context([]) })
  assert.deepEqual([bad.status, bad.stderr], [2, ""])
  assert.deepEqual(JSON.parse(bad.stdout), { status: 2, error: "unknown argument --nope" })
  const broken = {
    ...context([]),
    changed: () => {
      throw new TypeError("boom")
    },
  }
  const fault = await main({ root: ".", argv: ["--json"], table, context: broken })
  assert.deepEqual([fault.status, fault.stderr], [2, ""])
  assert.deepEqual(JSON.parse(fault.stdout), { status: 2, error: "boom", fault: true })
  const help = await main({ root: ".", argv: ["--json", "--help"], table, context: context([]) })
  assert.equal(JSON.parse(help.stdout).status, 0)
  const ok = await main({ root: ".", argv: ["--json", "--check"], table, context: context([]) })
  assert.equal(JSON.parse(ok.stdout).status, 1)
  assert.equal(ok.stderr, "")
})

test("without --json an error is one line on stderr, and a fault in regen itself says so", async () => {
  const { table } = world()
  const bad = await main({ root: ".", argv: ["--nope"], table, context: context([]) })
  assert.deepEqual([bad.status, bad.stdout, bad.stderr], [2, "", "regen: unknown argument --nope"])
  const broken = {
    ...context([]),
    changed: () => {
      throw new TypeError("boom")
    },
  }
  const fault = await main({ root: ".", argv: [], table, context: broken })
  assert.equal(fault.stderr, "regen: boom\nregen: this is a fault in regen itself; its folder is tooling/regen")
})

const repository = () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "regen-base-"))
  execFileSync("git", ["init", "-q"], { cwd: root })
  return root
}

test("a missing base names the ref that was given, and fetch advice only for a remote branch", () => {
  const root = repository()
  try {
    const advice = (base) => {
      try {
        contextFor(root, base).baseCommit()
      } catch (error) {
        return error.message
      }
      return undefined
    }
    assert.equal(
      advice("origin/main"),
      "origin/main is missing, so changed inputs cannot be found. Run: git fetch origin main",
    )
    assert.equal(
      advice("origin/release"),
      "origin/release is missing, so changed inputs cannot be found. Run: git fetch origin release",
    )
    assert.equal(
      advice("v1"),
      "v1 is not a ref in this repository, so changed inputs cannot be found. Pass --base with a ref git branch -a lists",
    )
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test("the README says where to run it and why, and what pnpm does to the lockfile first", () => {
  const readme = fs.readFileSync(path.join(import.meta.dirname, "README.md"), "utf8")
  assert.match(readme, /Run it from the repo root/)
  assert.match(readme, /pnpm -w regen/)
  assert.match(readme, /nearest `package\.json`/)
  assert.match(readme, /pnpm runs its own install before a script/)
})
