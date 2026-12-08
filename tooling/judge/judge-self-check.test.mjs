import assert from "node:assert/strict"
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"

import { copyFolder, planBatches, writeJudgeFiles } from "./judge-blocks.mjs"
import { conditionOf } from "../../packages/taste/src/testing/verdict-evidence.ts"
import { imageOf, judgeText, requested } from "./judge-sheet.mjs"

const root = mkdtempSync(path.join(os.tmpdir(), "judge-self-check-test-"))
process.on("exit", () => rmSync(root, { recursive: true, force: true }))

const checkout = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../..")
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
  const command = `node ${checkout}/tooling/judge/judge-blocks.mjs record . answers.json --vendor <vendor> --model <model> --dry-run`
  assert.ok(text.includes(command), `judge.md for ${final} lacks the self-check command`)
  assert.match(text, /from the folder that holds this file/)
  assert.ok(!text.includes(final), `judge.md for ${final} names its own folder`)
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

const legacy = path.join(root, "legacy", "sonnet")
writeJudge(legacy, [kpi])
const legacyText = readFileSync(path.join(`${legacy}.partial`, "judge.md"), "utf8")
renameSync(`${legacy}.partial`, legacy)
writeFileSync(path.join(legacy, "answers.json"), "{}")
writeFileSync(
  path.join(legacy, "judge.md"),
  legacyText.replace(
    /```sh\n[^\n]*\n```/,
    `\`\`\`sh\nnode ${checkout}/tooling/judge/judge-blocks.mjs record ${legacy} <your answer file> --vendor <vendor> --model <model> --dry-run\n\`\`\``,
  ),
)

const copied = path.join(root, "legacy", "opus")
await copyFolder(legacy, copied)
assertSelfChecked(copied, copied)
assert.ok(
  !readFileSync(path.join(copied, "judge.md"), "utf8").includes(legacy),
  "the copy still names the source folder",
)
assert.equal(existsSync(path.join(copied, "answers.json")), false, "the copy carries the source's answers")
assert.equal(existsSync(path.join(copied, "images", "kpi-standard.png")), true)
assert.equal(JSON.parse(readFileSync(path.join(legacy, "manifest.json"), "utf8")).folder, legacy)
const staging = path.join(root, "judge-f5", "reask-measure-opus-stage", name)
const stagedPair = writeJudge(staging, sheets)
renameSync(stagedPair, staging)
assert.equal(JSON.parse(readFileSync(path.join(staging, "manifest.json"), "utf8")).folder, staging)
const moved = path.join(root, "judge-f5", "reask-measure-opus")
await copyFolder(staging, moved, { move: true })
assertSelfChecked(moved, moved)
assert.equal(existsSync(staging), false, "the staging folder is still there")
assert.ok(
  !readFileSync(path.join(moved, "judge.md"), "utf8").includes("-stage"),
  "the moved folder names its staging path",
)
await assert.rejects(copyFolder(legacy, copied), /already contains files/)
await assert.rejects(copyFolder(path.join(root, "missing"), path.join(root, "nowhere")), /not a frozen judge folder/)

console.log("judge-self-check tests passed")
