import assert from "node:assert/strict"
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"

import { planBatches, writeJudgeFiles } from "./judge-blocks.mjs"
import { conditionOf } from "../packages/taste/src/testing/verdict-evidence.ts"
import { imageOf, judgeText, requested } from "./judge-sheet.mjs"

const root = mkdtempSync(path.join(os.tmpdir(), "judge-self-check-test-"))
process.on("exit", () => rmSync(root, { recursive: true, force: true }))

const checkout = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..")
const kpi = {
  block: "kpi",
  format: "wide",
  styles: ["standard", "editorial"],
  definition: "sha256:tree",
  checklist: "sha256:rules",
  rules: [
    { id: "label.rule", rule: "Does it have a label?" },
    { id: "number.rule", rule: "Is the number legible?" },
  ],
}

const writeJudge = (final, sheets) => {
  const staged = `${final}.partial`
  mkdirSync(path.join(staged, "images"), { recursive: true })
  for (const sheet of sheets)
    for (const [style] of requested(sheet, sheet.asks))
      writeFileSync(path.join(staged, "images", imageOf(sheet, style)), imageOf(sheet, style))
  writeJudgeFiles(staged, sheets, conditionOf, final)
  return staged
}

const assertSelfChecked = (staged, final) => {
  const text = readFileSync(path.join(staged, "judge.md"), "utf8")
  const command = `node ${checkout}/scripts/judge-blocks.mjs record ${final} <your answer file> --vendor <vendor> --model <model> --dry-run`
  assert.ok(text.includes(command), `judge.md for ${final} lacks the self-check command`)
  assert.match(text, /until the dry run reports 0 refused/)
  assert.match(text, /Write no script that writes answers or evidence/)
  assert.match(text, /must include the dry run's final summary line/)
  const manifest = JSON.parse(readFileSync(path.join(staged, "manifest.json"), "utf8"))
  assert.equal(manifest.repo, checkout)
  assert.equal(manifest.folder, final)
}

const whole = path.join(root, "render")
assertSelfChecked(writeJudge(whole, [kpi]), whole)

const pair = { block: "kpi", image: "kpi-standard.png", rule: "label.rule" }
const catalog = {
  blocks: new Map([["kpi", { need: "prove" }]]),
  sheetOf: () => kpi,
}
const [{ name, sheets }] = planBatches([pair], catalog)
const paired = path.join(root, "pairs", name)
assertSelfChecked(writeJudge(paired, sheets), paired)

assert.doesNotMatch(judgeText([kpi], conditionOf), /Self-check/)

console.log("judge-self-check tests passed")
