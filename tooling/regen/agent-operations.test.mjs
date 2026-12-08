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

const naming =
  (...words) =>
  (error) =>
    error instanceof RegenError && words.every((word) => error.message.includes(word))

test("names two files that make the same operation", () => {
  inScratch(({ root, write }) => {
    write(`${operationFolder}/findWords.ts`, operation("findWords"))
    assert.throws(
      () => operationsStale(root),
      naming(`${operationFolder}/find-words.ts`, `${operationFolder}/findWords.ts`),
    )
  })
})

test("refuses an operation named like a function every script already has", () => {
  for (const [stem, name] of [
    ["print", "print"],
    ["parse-int", "parseInt"],
    ["console", "console"],
  ])
    inScratch(({ root, write }) => {
      write(`${operationFolder}/${stem}.ts`, operation(name))
      assert.throws(() => operationsStale(root), naming(`${operationFolder}/${stem}.ts`, name))
    })
})

const manyBullets = [
  "# Guide",
  "",
  "## Operations",
  "",
  "- `findWords({ query })` finds words.",
  "- `get()` reads.",
  "- `findWords({ near })` finds words near a layer.",
  "  - `near`: a layer id.",
  "- `remove()` removes.",
  "",
  "## Look fields",
  "",
].join("\n")

test("keeps each of an operation's bullets where the guide has it", () => {
  inScratch(({ root, write, read }) => {
    write(executeGuide, manyBullets)
    write(
      `${operationFolder}/find-words.md`,
      "- `findWords({ query })` finds words.\n- `findWords({ near })` finds words near a layer.\n  - `near`: a layer id.\n",
    )
    writeOperations(root)
    assert.equal(read(executeGuide), manyBullets)
    write(
      `${operationFolder}/find-words.md`,
      "- `findWords({ query })` finds the words.\n- `findWords({ near })` finds words near a layer.\n- `findWords({ all })` finds every word.\n",
    )
    writeOperations(root)
    assert.equal(
      read(executeGuide),
      manyBullets
        .replace("finds words.\n", "finds the words.\n")
        .replace("  - `near`: a layer id.\n", "")
        .replace("- `remove()` removes.\n", "- `remove()` removes.\n- `findWords({ all })` finds every word.\n"),
    )
    write(`${operationFolder}/find-words.md`, "- `findWords({ query })` finds words.\n")
    writeOperations(root)
    assert.equal(
      read(executeGuide),
      manyBullets.replace("- `findWords({ near })` finds words near a layer.\n  - `near`: a layer id.\n", ""),
    )
  })
})

test("writes the list the way the formatter lays it out, one name a line once it passes 120 characters", () => {
  inScratch(({ root, write, read }) => {
    for (const name of [
      "alpha",
      "bravo",
      "charlie",
      "delta",
      "echo",
      "foxtrot",
      "golf",
      "hotel",
      "india",
      "juliet",
      "kilo",
    ])
      write(`${operationFolder}/${name}.ts`, operation(name))
    writeOperations(root)
    assert.match(read(operationList), /\nexport const operations = \{\n {2}alpha,\n[\s\S]* {2}ping,\n\}\n$/)
  })
})

test("lists an account operation, defined with defineAccountOperation, beside the deck operations", () => {
  inScratch(({ root, write, read }) => {
    write(
      `${operationFolder}/make-copy.ts`,
      'export const makeCopy = defineAccountOperation({\n  name: "makeCopy",\n})\n',
    )
    writeOperations(root)
    assert.match(read(operationList), /import \{ makeCopy \} from "\.\/make-copy\.js"/)
  })
})
