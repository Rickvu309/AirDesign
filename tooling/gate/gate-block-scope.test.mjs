import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { test } from "node:test"
import { fileURLToPath } from "node:url"
import { blockScopeFor, testsNamingBlocks } from "./gate-block-scope.mjs"

const repoRoot = fileURLToPath(new URL("../..", import.meta.url))
const taste = "packages/taste"
const statement = `${taste}/src/blocks/state/statement`
const themes = `${taste}/src/blocks/state/themes`

test("edits anywhere in a block's folder, and its card, check only its need", () => {
  for (const changed of [
    [`${statement}/block.json`, `${statement}/testing/measure.ts`, `${statement}/testing/fixture.ts`],
    [`${themes}/block.ts`],
    [`${themes}/block.test.ts`],
    [`${taste}/files/cards/statement.json`],
  ])
    assert.deepEqual(blockScopeFor(repoRoot, changed)?.needs, new Set(["state"]), changed.join(" "))
})

test("a block in a folder relates the tests that name it", () => {
  assert.deepEqual(
    testsNamingBlocks(
      repoRoot,
      [`${themes}/block.test.ts`, `${taste}/src/block-overflow.test.ts`],
      blockScopeFor(repoRoot, [`${themes}/block.ts`]),
    ),
    [`${themes}/block.test.ts`],
  )
})

test("a block in a folder stays in its need until a file outside the folder reads it", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "gate-block-scope-"))
  const put = (file, content) => {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true })
    fs.writeFileSync(path.join(root, file), content)
  }
  try {
    execFileSync("git", ["init", "-q"], { cwd: root })
    const folder = `${taste}/src/blocks/state/example`
    put(`${folder}/block.ts`, 'import "./steps.js"')
    put(`${folder}/steps.ts`, "")
    put(`${taste}/src/catalog/by-need/state.ts`, 'import "../../blocks/state/example/block.js"')
    assert.deepEqual(blockScopeFor(root, [`${folder}/steps.ts`])?.needs, new Set(["state"]))
    put(`${taste}/src/other.ts`, 'import "./blocks/state/example/steps.js"')
    assert.equal(blockScopeFor(root, [`${folder}/steps.ts`]), undefined)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})
