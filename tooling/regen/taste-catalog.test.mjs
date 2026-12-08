import assert from "node:assert/strict"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { test } from "node:test"
import { RegenError } from "./engine.mjs"
import {
  blockFolder,
  blockNames,
  catalogStale,
  fixtureFolder,
  measureFolder,
  partFolder,
  partVariableFolder,
  writeCatalog,
} from "./taste-catalog.mjs"

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..")

const block = (ident, name, need) =>
  `export const ${ident} = defineBlock({\n  name: "${name}",\n  need: "${need}",\n  purpose: "",\n})\n`

const scratch = () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "regen-taste-"))
  const write = (file, text) => {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true })
    fs.writeFileSync(path.join(root, file), text)
  }
  write(`${blockFolder}/agenda.ts`, block("agenda", "agenda", "plan"))
  write(`${blockFolder}/table.ts`, `export function tableBlock() {}\n`)
  write(`${measureFolder}/agenda.ts`, `export const agenda = {}\n`)
  write(`${partFolder}/bar.ts`, `export const bar = definePart({\n  name: "bar",\n})\n`)
  write(`${partFolder}/kit.ts`, `export type Part = unknown\n`)
  write(`${partVariableFolder}/bar.json`, "{}\n")
  write(blockNames, `{\n  "agenda": "agenda",\n  "zz-old": null\n}\n`)
  return { root, write, read: (file) => fs.readFileSync(path.join(root, file), "utf8") }
}

test("this repository's catalog is what its block and part files define", () => {
  assert.deepEqual(catalogStale(repoRoot), [])
})

test("a new block file is listed under its need and its name kept after one write, and a second write changes nothing", () => {
  const { root, write, read } = scratch()
  try {
    writeCatalog(root)
    write(`${blockFolder}/thirty-sixty-ninety.ts`, block("thirtySixtyNinety", "30-60-90", "plan"))
    write(`${measureFolder}/thirty-sixty-ninety.ts`, `export const thirtySixtyNinety = {}\n`)
    write(`${fixtureFolder}/thirty-sixty-ninety.ts`, `export const thirtySixtyNinety = {}\n`)
    assert.deepEqual(
      catalogStale(root).map(({ file }) => file),
      [
        `${blockFolder}/by-need/plan.ts`,
        `${measureFolder}/by-need/plan.ts`,
        `${fixtureFolder}/by-need/plan.ts`,
        blockNames,
      ],
    )
    writeCatalog(root)
    assert.equal(
      read(`${blockFolder}/by-need/plan.ts`),
      'import { thirtySixtyNinety } from "../thirty-sixty-ninety.js"\nimport { agenda } from "../agenda.js"\n\nexport const plan = [thirtySixtyNinety, agenda]\n',
    )
    assert.match(read(`${measureFolder}/by-need/plan.ts`), /^ {2}"30-60-90": thirtySixtyNinety,\n {2}agenda,$/m)
    assert.equal(read(blockNames), `{\n  "30-60-90": "30-60-90",\n  "agenda": "agenda",\n  "zz-old": null\n}\n`)
    assert.deepEqual(catalogStale(root), [])
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test("a catalog list one byte off what the block files define is stale", () => {
  const { root, write, read } = scratch()
  try {
    writeCatalog(root)
    const list = `${blockFolder}/by-need/plan.ts`
    write(list, `${read(list)} `)
    assert.deepEqual(
      catalogStale(root).map(({ file }) => file),
      [list],
    )
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test("a block file that does not export its own name is refused with the fix", () => {
  const { root, write } = scratch()
  try {
    write(`${blockFolder}/kpi.ts`, block("kpiBlock", "kpi", "prove"))
    assert.throws(
      () => writeCatalog(root),
      (error) => error instanceof RegenError && /exports kpi/.test(error.message),
    )
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test("a block in its need's folder is listed from there, with the measure and fixture in its testing folder", () => {
  const { root, write, read } = scratch()
  try {
    const folder = `${blockFolder}/plan/thirty-sixty-ninety`
    write(`${folder}/block.ts`, block("thirtySixtyNinety", "30-60-90", "plan"))
    write(`${folder}/testing/measure.ts`, `export const thirtySixtyNinety = {}\n`)
    write(`${folder}/testing/fixture.ts`, `export const thirtySixtyNinety = {}\n`)
    write(`${folder}/steps.ts`, `export const steps = []\n`)
    writeCatalog(root)
    assert.equal(
      read(`${blockFolder}/by-need/plan.ts`),
      'import { thirtySixtyNinety } from "../plan/thirty-sixty-ninety/block.js"\nimport { agenda } from "../agenda.js"\n\nexport const plan = [thirtySixtyNinety, agenda]\n',
    )
    assert.match(
      read(`${measureFolder}/by-need/plan.ts`),
      /^import \{ thirtySixtyNinety \} from "\.\.\/\.\.\/\.\.\/blocks\/plan\/thirty-sixty-ninety\/testing\/measure\.js"$/m,
    )
    assert.match(
      read(`${fixtureFolder}/by-need/plan.ts`),
      /^import \{ thirtySixtyNinety \} from "\.\.\/\.\.\/\.\.\/blocks\/plan\/thirty-sixty-ninety\/testing\/fixture\.js"$/m,
    )
    assert.match(read(blockNames), /"30-60-90": "30-60-90"/)
    assert.deepEqual(catalogStale(root), [])
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test("a block whose need field disagrees with its folder is refused with the fix", () => {
  const { root, write } = scratch()
  try {
    write(`${blockFolder}/state/kpi/block.ts`, block("kpi", "kpi", "prove"))
    assert.throws(
      () => writeCatalog(root),
      (error) => error instanceof RegenError && /move it to blocks\/prove\//.test(error.message),
    )
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})
