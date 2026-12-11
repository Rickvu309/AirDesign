import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { test } from "node:test"
import { checkSteps } from "../check/check-steps.mjs"
import { RegenError, orderGenerators } from "./engine.mjs"
import { declaredDoors, generators, ownDoors, wholeOutputs } from "./generators.mjs"

const byName = (name) => generators.find((generator) => generator.name === name)

test("the table is valid, and each generator pairs with a check that really exists", () => {
  orderGenerators(generators)
  for (const { name, check } of generators)
    if (check !== undefined) assert.notEqual(checkSteps.kindOf(check), undefined, `${name} pairs with ${check}`)
})

test("no two generators write the same file", () => {
  const files = generators.flatMap((generator) => generator.writes)
  assert.equal(new Set(files).size, files.length)
})

test("the packs page, the lockfile and the feature index are safe, and the changelog and the timing records need a decision", () => {
  assert.deepEqual(
    generators.map(({ name, safe }) => [name, safe]),
    [
      ["packs-page", true],
      ["doors", true],
      ["todo-ceiling", true],
      ["feature-index", true],
      ["taste-catalog", true],
      ["agent-operations", true],
      ["product-version", true],
      ["env-example", true],
      ["site-docs", true],
      ["trusted-logos", true],
      ["licence", true],
      ["lockfile", true],
      ["changelog", false],
      ["timing-records", false],
    ],
  )
})

test("whole lists only files a clean check proves regen would leave as they are, never one it writes in part or checks loosely", () => {
  assert.ok(wholeOutputs.includes("docs/packs.md"))
  assert.ok(wholeOutputs.includes("packages/taste/src/parts/list.ts"))
  assert.ok(wholeOutputs.includes("packages/doom/src/index.ts"))
  assert.ok(wholeOutputs.includes("packages/agent/src/operations/list.ts"))
  for (const loose of [
    "packages/taste/files/blocks/names.json",
    "packages/taste/files/procedures/execute/SKILL.md",
    "packwerk.yml",
    "pnpm-lock.yaml",
    ".agents/skills/verify-airdesign/features/README.md",
    ...byName("timing-records").writes,
  ])
    assert.ok(!wholeOutputs.includes(loose), loose)
})

const repo = (ceiling, entries) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "regen-todo-"))
  execFileSync("git", ["init", "-q"], { cwd: root })
  fs.writeFileSync(
    path.join(root, "packwerk.yml"),
    `include:\n  - "a/**"\nmetadata:\n  todo_ceiling: ${ceiling}\nlayers:\n  - app\n`,
  )
  fs.mkdirSync(path.join(root, "a"))
  const todo =
    entries === 0
      ? "{}\n"
      : `a:\n  b:\n    violations:\n      - privacy\n    files:\n${"      - x.ts\n".repeat(entries)}`
  fs.writeFileSync(path.join(root, "a", "pack_todo.yml"), todo)
  return root
}

test("a ceiling above the entries is lowered to them, and a second run finds nothing", async () => {
  const root = repo(5, 2)
  try {
    const todo = byName("todo-ceiling")
    assert.deepEqual(
      (await todo.stale({ root })).map(({ file, decision }) => [file, decision]),
      [["packwerk.yml", undefined]],
    )
    todo.fix({ root })
    assert.match(fs.readFileSync(path.join(root, "packwerk.yml"), "utf8"), /^ {2}todo_ceiling: 2$/m)
    assert.match(fs.readFileSync(path.join(root, "packwerk.yml"), "utf8"), /layers:\n {2}- app\n$/)
    assert.deepEqual(await todo.stale({ root }), [])
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test("a ceiling below the entries is a decision, never a rewrite", async () => {
  const root = repo(0, 2)
  try {
    const [item] = await byName("todo-ceiling").stale({ root })
    assert.equal(item.file, "packwerk.yml")
    assert.match(item.decision, /baseline only shrinks/)
    assert.equal(item.command, null)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test("doors are read from the door entries of pack.yml files", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "regen-doors-"))
  try {
    execFileSync("git", ["init", "-q"], { cwd: root })
    fs.mkdirSync(path.join(root, "kit"))
    fs.writeFileSync(path.join(root, "kit", "pack.yml"), "door:\n  src/index.ts:\n    src/a.ts: [a]\n")
    fs.mkdirSync(path.join(root, "plain"))
    fs.writeFileSync(path.join(root, "plain", "pack.yml"), "public: []\n")
    assert.deepEqual(declaredDoors(root), [{ folder: "kit", files: ["kit/src/index.ts"] }])
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test("a door ts-packwerk would write into another pack is not counted as the declaring pack's own", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "regen-own-doors-"))
  const write = (file, text) => {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true })
    fs.writeFileSync(path.join(root, file), text)
  }
  try {
    execFileSync("git", ["init", "-q"], { cwd: root })
    write("pack.yml", "public: []\n")
    write("kit/pack.yml", "door:\n  index.ts: {}\n  ../other/a.ts: {}\n  inner/index.ts: {}\n  ../kit/b.ts: {}\n")
    write("kit/inner/pack.yml", "public: []\n")
    write("other/pack.yml", "public: []\n")
    write("top.ts", "")
    write("pack.yml", "door:\n  top.ts: {}\n  kit/c.ts: {}\n")
    assert.deepEqual(ownDoors(root).toSorted(), ["kit/b.ts", "kit/index.ts", "top.ts"])
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

const timing = (changed) =>
  byName("timing-records").stale({
    root: ".",
    baseCommit: () => "base",
    changed: () => changed,
  })

test("a timing record changed beside other files is listed with the command that puts it back", async () => {
  assert.deepEqual(await timing(["scripts/a.mjs", "tests/browser/spec-seconds.json"]), [
    {
      file: "tests/browser/spec-seconds.json",
      why: "changed beside other files",
      command: ["git", "checkout", "origin/main", "--", "tests/browser/spec-seconds.json"],
    },
  ])
})

test("a timing record is put back to the base that was given", async () => {
  const [item] = await byName("timing-records").stale({
    root: ".",
    base: "origin/release",
    baseCommit: () => "base",
    changed: () => ["scripts/a.mjs", "tests/browser/spec-seconds.json"],
  })
  assert.deepEqual(item.command, ["git", "checkout", "origin/release", "--", "tests/browser/spec-seconds.json"])
})

test("a ceiling line that is gone is a decision with no command that would not help", async () => {
  const root = repo(0, 0)
  fs.writeFileSync(path.join(root, "packwerk.yml"), 'include:\n  - "a/**"\nlayers:\n  - app\n')
  try {
    const [item] = await byName("todo-ceiling").stale({ root })
    assert.equal(item.command, null)
    assert.match(item.why, /no metadata.todo_ceiling line/)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test("a missing packwerk.yml is one plain refusal from each generator that reads it", async () => {
  const root = repo(0, 0)
  fs.rmSync(path.join(root, "packwerk.yml"))
  try {
    for (const name of ["todo-ceiling", "packs-page"])
      await assert.rejects(
        async () => byName(name).stale({ root, base: "origin/main" }),
        (error) =>
          error instanceof RegenError && /^packwerk\.yml is missing\. Restore it: git checkout /.test(error.message),
        name,
      )
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test("a timing record changed alone, or no record changed, is fine", async () => {
  assert.deepEqual(await timing(["tests/browser/spec-seconds.json"]), [])
  assert.deepEqual(await timing(["scripts/a.mjs"]), [])
})

test("the lockfile is stale only when pnpm says it is outdated, and any other failure is loud", () => {
  const lockfile = byName("lockfile")
  const ctx = (status, stderr) => ({ root: ".", run: () => ({ status, stderr, stdout: "" }) })
  assert.deepEqual(lockfile.stale(ctx(0, "")), [])
  assert.deepEqual(lockfile.stale(ctx(1, "ERR_PNPM_OUTDATED_LOCKFILE")), [
    { file: "pnpm-lock.yaml", why: "does not match the package.json files" },
  ])
  assert.throws(() => lockfile.stale(ctx(1, "ENOTFOUND registry")), /could not read the lockfile: ENOTFOUND registry/)
})

test("a deleted lockfile is stale, not a fault", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "regen-lock-"))
  try {
    assert.deepEqual(
      byName("lockfile").stale({ root, run: () => ({ status: 1, stderr: "ERR_PNPM_NO_LOCKFILE", stdout: "" }) }),
      [{ file: "pnpm-lock.yaml", why: "is missing" }],
    )
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})
