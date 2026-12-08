import assert from "node:assert/strict"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { test } from "node:test"
import { fileURLToPath } from "node:url"
import { RegenError } from "./engine.mjs"
import { executeGuide, operationFolder, operationList, operationsStale, writeOperations } from "./agent-operations.mjs"

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..")

const operation = (name) => `export const ${name} = defineOperation({\n  name: "${name}",\n})\n`

const guide = [
  "# Guide",
  "",
  "## Operations",
  "",
  "- `insert({ kind })` adds a layer.",
  "  - `text`: words.",
  "- `findWords({ query })` finds words.",
  "- `get()` reads.",
  "",
  "## Look fields",
  "",
  "- Colours.",
  "",
].join("\n")

const scratch = () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "regen-operations-"))
  const write = (file, text) => {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true })
    fs.writeFileSync(path.join(root, file), text)
  }
  write(`${operationFolder}/find-words.ts`, operation("findWords"))
  write(`${operationFolder}/find-words.test.ts`, "export {}\n")
  write(`${operationFolder}/ping.ts`, operation("ping"))
  write(executeGuide, guide)
  return { root, write, read: (file) => fs.readFileSync(path.join(root, file), "utf8") }
}

const inScratch = (run) => {
  const made = scratch()
  try {
    run(made)
  } finally {
    fs.rmSync(made.root, { recursive: true, force: true })
  }
}

test("lists each operation file by its camelCase name, leaving out tests and the list itself", () => {
  inScratch(({ root, read }) => {
    assert.deepEqual(
      operationsStale(root).map(({ file }) => file),
      [operationList],
    )
    writeOperations(root)
    assert.equal(
      read(operationList),
      'import { findWords } from "./find-words.js"\nimport { ping } from "./ping.js"\n\nexport const operations = { findWords, ping }\n',
    )
    assert.equal(read(executeGuide), guide)
    assert.deepEqual(operationsStale(root), [])
  })
})

test("puts an operation's bullet in place of the one that starts with its call, and adds a new one last", () => {
  inScratch(({ root, write, read }) => {
    write(
      `${operationFolder}/find-words.md`,
      "- `findWords({ query, limit? })` finds words.\n  - `limit`: at most 10.\n",
    )
    write(`${operationFolder}/ping.md`, "- `ping()` answers pong.\n")
    writeOperations(root)
    assert.equal(
      read(executeGuide),
      guide.replace(
        "- `findWords({ query })` finds words.\n- `get()` reads.\n",
        "- `findWords({ query, limit? })` finds words.\n  - `limit`: at most 10.\n- `get()` reads.\n- `ping()` answers pong.\n",
      ),
    )
    assert.deepEqual(operationsStale(root), [])
    write(executeGuide, read(executeGuide).replace("answers pong", "answers"))
    assert.deepEqual(
      operationsStale(root).map(({ file }) => file),
      [executeGuide],
    )
  })
})

test("refuses a file that does not define its operation, and a bullet that does not start with its call", () => {
  inScratch(({ root, write }) => {
    write(`${operationFolder}/ping.ts`, 'export const pong = defineOperation({\n  name: "ping",\n})\n')
    assert.throws(() => operationsStale(root), RegenError)
  })
  inScratch(({ root, write }) => {
    write(`${operationFolder}/ping.md`, "Ping answers pong.\n")
    assert.throws(() => operationsStale(root), RegenError)
  })
})

test("this repository's operation list and execute guide are what its operation files define", () => {
  assert.deepEqual(operationsStale(repoRoot), [])
})

test("refuses a bullet file with no operation file beside it, naming it", () => {
  inScratch(({ root, write }) => {
    write(`${operationFolder}/ghost.md`, "- `ghost()` haunts.\n")
    assert.throws(
      () => operationsStale(root),
      (error) => error instanceof RegenError && error.message.includes(`${operationFolder}/ghost.md`),
    )
  })
})
