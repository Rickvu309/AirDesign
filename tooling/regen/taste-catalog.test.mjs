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

const block = (ident, name) => `export const ${ident} = defineBlock({\n  name: "${name}",\n  purpose: "",\n})\n`

const scratch = () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "regen-taste-"))
  const write = (file, text) => {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true })
    fs.writeFileSync(path.join(root, file), text)
  }
  write(`${blockFolder}/plan/agenda/block.ts`, block("agenda", "agenda"))
  write(`${blockFolder}/plan/agenda/testing/measure.ts`, `export const agenda = {}\n`)
  write(`${blockFolder}/table.ts`, `export function tableBlock() {}\n`)
  write(`${partFolder}/bar/part.ts`, `export const bar = definePart({\n  name: "bar",\n})\n`)
  write(`${partFolder}/kit.ts`, `export type Part = unknown\n`)
  write(`${partVariableFolder}/bar.json`, "{}\n")
  write(blockNames, `{\n  "agenda": "agenda",\n  "zz-old": null\n}\n`)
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

test("this repository's catalog is what its block and part files define", () => {
  assert.deepEqual(catalogStale(repoRoot), [])
})

test("a new block folder is listed under its folder's need, its name kept, and a second write changes nothing", () =>
  inScratch(({ root, write, read }) => {
    writeCatalog(root)
    const folder = `${blockFolder}/plan/thirty-sixty-ninety`
    write(`${folder}/block.ts`, block("thirtySixtyNinety", "30-60-90"))
    write(`${folder}/steps.ts`, `export const steps = []\n`)
    write(`${folder}/testing/measure.ts`, `export const thirtySixtyNinety = {}\n`)
    write(`${folder}/testing/fixture.ts`, `export const thirtySixtyNinety = {}\n`)
    assert.deepEqual(
      catalogStale(root).map(({ file }) => file),
      [
        `packages/taste/src/catalog/by-need/plan.ts`,
        `${measureFolder}/by-need/plan.ts`,
        `${fixtureFolder}/by-need/plan.ts`,
        blockNames,
      ],
    )
    writeCatalog(root)
    assert.equal(
      read(`packages/taste/src/catalog/by-need/plan.ts`),
      'import { inNeed } from "../../families/kit/define-block.js"\nimport { thirtySixtyNinety } from "../../blocks/plan/thirty-sixty-ninety/block.js"\nimport { agenda } from "../../blocks/plan/agenda/block.js"\n\nexport const plan = inNeed("plan", [thirtySixtyNinety, agenda])\n',
    )
    assert.match(
      read(`${measureFolder}/by-need/plan.ts`),
      /^import \{ thirtySixtyNinety \} from "\.\.\/\.\.\/\.\.\/blocks\/plan\/thirty-sixty-ninety\/testing\/measure\.js"$/m,
    )
    assert.match(read(`${measureFolder}/by-need/plan.ts`), /^ {2}"30-60-90": thirtySixtyNinety,\n {2}agenda,$/m)
    assert.match(
      read(`${fixtureFolder}/by-need/plan.ts`),
      /^import \{ thirtySixtyNinety \} from "\.\.\/\.\.\/\.\.\/blocks\/plan\/thirty-sixty-ninety\/testing\/fixture\.js"$/m,
    )
    assert.equal(read(blockNames), `{\n  "30-60-90": "30-60-90",\n  "agenda": "agenda",\n  "zz-old": null\n}\n`)
    assert.deepEqual(catalogStale(root), [])
  }))

test("a block file that does not export its own name is refused with the fix", () =>
  inScratch(({ root, write }) => {
    write(`${blockFolder}/prove/kpi/block.ts`, block("kpiBlock", "kpi"))
    assert.throws(
      () => writeCatalog(root),
      (error) => error instanceof RegenError && /exports kpi/.test(error.message),
    )
  }))

test("a block that writes its own need line is refused, because its folder names the need", () =>
  inScratch(({ root, write }) => {
    write(`${blockFolder}/state/kpi/block.ts`, block("kpi", "kpi").replace("  purpose", '  need: "prove",\n  purpose'))
    assert.throws(
      () => writeCatalog(root),
      (error) => error instanceof RegenError && /remove the line/.test(error.message),
    )
  }))

const definition = (name, block = { purpose: "" }) =>
  `${JSON.stringify({ definition: name, kind: "block", v: 1, block, props: {}, root: { type: "frame", name } })}\n`

test("a block written as a definition file is listed through the data block adapter, its name kept", () =>
  inScratch(({ root, write, read }) => {
    write(`${blockFolder}/plan/roadmap/block.json`, definition("roadmap"))
    writeCatalog(root)
    assert.equal(
      read(`packages/taste/src/catalog/by-need/plan.ts`),
      'import { dataBlock } from "../../families/kit/data-block.js"\nimport { inNeed } from "../../families/kit/define-block.js"\nimport { agenda } from "../../blocks/plan/agenda/block.js"\nimport roadmap from "../../blocks/plan/roadmap/block.json" with { type: "json" }\n\nexport const plan = inNeed("plan", [agenda, dataBlock(roadmap)])\n',
    )
    assert.equal(read(blockNames), `{\n  "agenda": "agenda",\n  "roadmap": "roadmap",\n  "zz-old": null\n}\n`)
    assert.deepEqual(catalogStale(root), [])
  }))

test("a definition file that writes its own need, or sits beside a block file, is refused with the fix", () => {
  inScratch(({ root, write }) => {
    write(`${blockFolder}/plan/roadmap/block.json`, definition("roadmap", { need: "plan" }))
    assert.throws(
      () => writeCatalog(root),
      (error) => error instanceof RegenError && /remove it/.test(error.message),
    )
  })
  inScratch(({ root, write }) => {
    write(`${blockFolder}/plan/agenda/block.json`, definition("agenda"))
    assert.throws(
      () => writeCatalog(root),
      (error) => error instanceof RegenError && /keep one/.test(error.message),
    )
  })
})
