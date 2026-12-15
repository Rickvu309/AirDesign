import assert from "node:assert/strict"
import { existsSync, globSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { test } from "node:test"
import { fileURLToPath } from "node:url"

import { answerIssues, templatedEvidence } from "../../packages/taste/src/testing/verdict-evidence.ts"
import { assertJudgeVendor } from "./judge-models.mjs"
import { pngHash, readJson, recordAnswers, renameModel, retireVerdicts, writeJson } from "./judge-record.mjs"
import { imageOf, requested, sheetName } from "./judge-sheet.mjs"

const root = mkdtempSync(path.join(os.tmpdir(), "judge-record-test-"))
process.on("exit", () => rmSync(root, { recursive: true, force: true }))
const judgeFolder = path.join(root, "judges")
const answerFile = path.join(judgeFolder, "answers.json")
const verdicts = path.join(root, "verdicts")
const stored = (relative) => JSON.parse(readFileSync(path.join(verdicts, relative), "utf8"))
const freezeFixture = (sheets) => {
  const images = {}
  const imageHashes = {}
  mkdirSync(path.join(judgeFolder, "images"), { recursive: true })
  for (const sheet of sheets)
    for (const [style] of requested(sheet, sheet.asks)) {
      const image = imageOf(sheet, style)
      images[image] = sheetName(sheet)
      const file = path.join(judgeFolder, "images", image)
      writeFileSync(file, image)
      imageHashes[image] = pngHash(file)
    }
  writeJson(path.join(judgeFolder, "images.json"), images)
  writeJson(path.join(judgeFolder, "manifest.json"), { sheets, imageHashes })
}

const cycle = {
  block: "cycle",
  format: "wide",
  styles: ["standard"],
  definition: "sha256:cycle",
  checklist: "sha256:cycle-rules",
  rules: [
    { id: "cycle.key", rule: "If steps differ in colour, does a key say why?" },
    { id: "cycle.order", rule: "Do the steps run clockwise?" },
  ],
}
const filedBy = (model, vendor, answer) =>
  writeJson(path.join(verdicts, "cycle", `${model}.json`), {
    block: "cycle",
    definition: cycle.definition,
    checklist: cycle.checklist,
    judge: { vendor, model },
    date: "2026-12-03",
    answers: { standard: { "cycle.key": { answer, evidence: `${model} saw the blue hub named Growth flywheel.` } } },
  })
freezeFixture([cycle])
mkdirSync(path.join(verdicts, "cycle"), { recursive: true })
filedBy("gemini", "google", "yes")
const settle = (overrides = {}) => {
  writeJson(answerFile, {
    "cycle-standard.png": {
      "cycle.key": { answer: "yes", evidence: "Steps share one grey fill; only the named hub is blue." },
    },
  })
  return recordAnswers({
    folder: judgeFolder,
    answersFile: answerFile,
    vendor: "anthropic",
    model: "claude-opus-5-5",
    verdictsDir: verdicts,
    answerIssues,
    decides: { rule: "cycle.key", reason: "The hub names itself; steps and arcs are uniform." },
    currentSheet: () => cycle,
    ...overrides,
  })
}
await test("records Astra design reviews under OpenAI only", () => {
  const model = "gpt-6.3-astra"
  assert.doesNotThrow(() => assertJudgeVendor({ model, vendor: "openai" }, { recording: true }))
  assert.throws(() => settle({ model, dryRun: true }), /gpt-6\.3-astra.*openai.*anthropic/)
})
await test("record refuses a vendor that does not match the named model", () => {
  assert.throws(() => settle({ model: "gpt-6.2-sol", dryRun: true }), /gpt-6\.2-sol.*openai.*anthropic/)
})
await test("record refuses an unknown model by name", () => {
  assert.throws(() => settle({ model: "unknown-judge", dryRun: true }), /Unknown judge model.*unknown-judge/)
})
await test("record requires an exact model id, including its version and spacing", () => {
  for (const [model, vendor] of [
    ["claude-totally-made-up", "anthropic"],
    ["gpt-", "openai"],
    ["gpt-6.2-sol ", "openai"],
  ])
    assert.throws(() => settle({ model, vendor, dryRun: true }), /Unknown judge model/)
})
await test("legacy model ids validate historical verdicts but cannot record new ones", () => {
  for (const [model, vendor] of [
    ["claude-sonnet", "anthropic"],
    ["gemini-4-hydrogen", "google"],
  ]) {
    assert.doesNotThrow(() => assertJudgeVendor({ model, vendor }))
    assert.throws(() => settle({ model, vendor, dryRun: true }), /legacy.*exact model id/i)
  }
})
test("every filed verdict names the vendor for its model", () => {
  const folder = fileURLToPath(new URL("../../packages/taste/files/verdicts/", import.meta.url))
  const files = globSync("**/*.json", { cwd: folder })
  assert.ok(files.length > 0, "expected filed verdicts")
  for (const file of files) {
    const { judge } = readJson(path.join(folder, file))
    assert.doesNotThrow(() => assertJudgeVendor(judge), file)
  }
})
assert.throws(
  settle,
  /cycle-standard\.png: cycle\.key: the recorded judges do not disagree, so there is no split to settle/,
)
filedBy("sonnet", "anthropic", "no")
filedBy("claude-opus-5-5", "anthropic", "yes")
assert.throws(settle, /already judged the whole sheet/)
const previousFullVerdict = stored("cycle/claude-opus-5-5.json")
const retiredHistory = [{ date: previousFullVerdict.date, answers: previousFullVerdict.answers }]
writeJson(path.join(verdicts, "cycle", "claude-opus-5-5.json"), {
  ...previousFullVerdict,
  answers: { standard: {} },
  history: retiredHistory,
})
settle()
const settled = stored("cycle/claude-opus-5-5.json")
assert.deepEqual(Object.keys(settled.answers.standard), ["cycle.key"])
assert.deepEqual(settled.history, retiredHistory)
assert.deepEqual(settled.decisions, {
  "cycle.key": {
    decidedBy: "majority",
    judges: ["gemini", "sonnet", "claude-opus-5-5"],
    reason: "The hub names itself; steps and arcs are uniform.",
  },
})

await test("a judge can settle a split after their earlier verdict is retired", () => {
  filedBy("grok-4.7", "xai", "yes")
  const grok = { model: "grok-4.7", vendor: "xai", dryRun: true }
  assert.match(settle(grok).problems.join("\n"), /already judged the whole sheet/)
  retireVerdicts({
    verdictsDir: verdicts,
    sheet: "cycle",
    model: grok.model,
    reason: "The previous drawing changed",
    currentSheet: () => cycle,
  })
  const retired = stored("cycle/grok-4.7.json")
  const result = settle(grok)
  assert.equal(result.asked, 1)
  assert.deepEqual(result.problems, [])
  assert.deepEqual(stored("cycle/grok-4.7.json"), retired)
})

filedBy("codex", "openai", "n/a")
const retiring = (sheet, filed, date) => ({
  filed: filed.map((entry) =>
    entry.verdict.judge.model === "codex"
      ? {
          ...entry,
          verdict: { ...entry.verdict, answers: { standard: {} }, history: [{ date, answers: entry.verdict.answers }] },
        }
      : entry,
  ),
  log: filed
    .filter(({ verdict }) => verdict.judge.model === "codex")
    .map(({ file }) => ({
      file,
      judge: "codex",
      style: "standard",
      rule: "cycle.key",
      reasons: ["applicable-na"],
      settledBy: ["gemini", "sonnet"],
    })),
})
writeJson(answerFile, {
  "cycle-standard.png": {
    "cycle.key": { answer: "yes", evidence: "Steps share one grey fill; only the named hub is blue." },
    "cycle.order": { answer: "yes", evidence: "Arrows run clockwise from Choice widens." },
  },
})
const geminiRecorded = recordAnswers({
  folder: judgeFolder,
  answersFile: answerFile,
  vendor: "google",
  model: "gemini-4-hydrogen-high",
  verdictsDir: verdicts,
  answerIssues,
  retireSettled: retiring,
  currentSheet: () => cycle,
})
assert.deepEqual(geminiRecorded.retired, [
  {
    file: "cycle/codex.json",
    judge: "codex",
    style: "standard",
    rule: "cycle.key",
    reasons: ["applicable-na"],
    settledBy: ["gemini", "sonnet"],
  },
])
assert.deepEqual(stored("cycle/codex.json").answers, { standard: {} })
assert.equal(stored("cycle/codex.json").history[0].answers.standard["cycle.key"].answer, "n/a")

const executed = {
  block: "column",
  variant: "grouped",
  definition: "sha256:column",
  checklist: "sha256:column-rules",
  judge: { vendor: "google", model: "gemini-4-hydrogen" },
  date: "2026-12-03",
  answers: { neutral: { "column.rule": { answer: "yes", evidence: "Four quarters, two columns each." } } },
}
mkdirSync(path.join(verdicts, "column"), { recursive: true })
writeJson(path.join(verdicts, "column", "gemini-4-hydrogen--grouped.json"), executed)
const rename = (extra = {}) =>
  renameModel({
    verdictsDir: verdicts,
    block: "column",
    from: "gemini-4-hydrogen",
    to: "gemini-4-hydrogen-high",
    reason: "executed model id",
    date: "2026-12-04",
    ...extra,
  })
for (const [to, error] of [
  ["claude-opus-5.5", /Unknown judge model/],
  ["claude-sonnet", /Legacy judge.*exact model id/],
  ["gpt-6.2-sol", /requires "openai", got "anthropic"/],
]) {
  await test(`rename refuses ${to} without moving the original verdict`, () => {
    const verdictsDir = mkdtempSync(path.join(root, "rename-"))
    const folder = path.join(verdictsDir, "column")
    const from = "claude-opus-5-5"
    const original = { ...executed, judge: { vendor: "anthropic", model: from } }
    const source = path.join(folder, `${from}--grouped.json`)
    mkdirSync(folder)
    writeJson(source, original)
    assert.throws(() => rename({ verdictsDir, from, to }), error)
    assert.deepEqual(readJson(source), original)
    assert.deepEqual(globSync("*.json", { cwd: folder }), [`${from}--grouped.json`])
  })
}
assert.throws(() => rename({ reason: " " }), /reason/)
assert.deepEqual(rename(), [
  { from: "column/gemini-4-hydrogen--grouped.json", to: "column/gemini-4-hydrogen-high--grouped.json" },
])
assert.equal(existsSync(path.join(verdicts, "column", "gemini-4-hydrogen--grouped.json")), false)
const renamed = stored("column/gemini-4-hydrogen-high--grouped.json")
assert.deepEqual(renamed.judge, { vendor: "google", model: "gemini-4-hydrogen-high" })
assert.deepEqual(renamed.answers, executed.answers)
assert.equal(renamed.date, executed.date)
assert.deepEqual(renamed.history.at(-1), {
  definition: executed.definition,
  checklist: executed.checklist,
  date: "2026-12-04",
  answers: {},
  renamed: { from: "gemini-4-hydrogen", to: "gemini-4-hydrogen-high", reason: "executed model id" },
})
writeJson(path.join(verdicts, "column", "gemini-4-hydrogen--grouped.json"), executed)
assert.throws(rename, /already holds/)
assert.throws(() => rename({ block: "box-plot" }), /no verdict from gemini-4-hydrogen/)

const pair = {
  block: "pie",
  format: "wide",
  styles: ["clinical", "midnight"],
  definition: "sha256:pie",
  checklist: "sha256:pie-rules",
  rules: [{ id: "pie.share", rule: "Does each share label keep its contrast against the slice fill?" }],
}
freezeFixture([pair])
const shares = (clinical, midnight) => {
  writeJson(answerFile, {
    "pie-clinical.png": { "pie.share": { answer: "yes", evidence: clinical } },
    "pie-midnight.png": { "pie.share": { answer: "yes", evidence: midnight } },
  })
  return {
    folder: judgeFolder,
    answersFile: answerFile,
    vendor: "anthropic",
    model: "claude-sonnet-5-5",
    verdictsDir: verdicts,
    answerIssues,
    templatedEvidence,
    currentSheet: () => pair,
  }
}
const templated = recordAnswers({
  ...shares("Navy 46% and 31% sit inside their slices.", "White 46% and 31% sit inside their slices."),
  dryRun: true,
})
assert.deepEqual(
  templated.faults.map(({ image, issues }) => [image, issues]),
  [
    ["pie-clinical.png", ["templated-evidence"]],
    ["pie-midnight.png", ["templated-evidence"]],
  ],
)
assert.throws(
  () =>
    recordAnswers(shares("Navy 46% and 31% sit inside their slices.", "White 46% and 31% sit inside their slices.")),
  /templated-evidence/,
)
assert.equal(existsSync(path.join(verdicts, "pie")), false)
recordAnswers(
  shares("Navy 46% and 31% sit inside their slices.", "The 23% slice carries its label outside on a leader."),
)

const { PNG } = await import("pngjs")
const page = (mark) => {
  const png = new PNG({ width: 100, height: 60 })
  png.data.fill(255)
  for (const [x, y, value] of mark) png.data.fill(value, (y * 100 + x) * 4, (y * 100 + x) * 4 + 3)
  return PNG.sync.write(png)
}
const bound = page([[10, 10, 24]])
const softened = page([
  [10, 10, 24],
  [11, 10, 250],
])
const reworded = page(Array.from({ length: 40 }, (_, at) => [20 + at, 30, 24]))
const fresh = path.join(root, "fresh")
mkdirSync(path.join(fresh, "state", "images"), { recursive: true })
const moved = {
  block: "gauge",
  format: "wide",
  styles: ["clinical"],
  definition: "sha256:today",
  checklist: "sha256:gauge-rules",
  rules: [
    { id: "gauge.rule", rule: "Is the band legible against its fill?" },
    { id: "gauge.gone", rule: "Was this rule dropped?" },
  ],
}
const today = { ...moved, rules: [moved.rules[0]] }
writeFileSync(path.join(fresh, "state", "images", "gauge-clinical.png"), bound)
mkdirSync(path.join(verdicts, "gauge"), { recursive: true })
writeJson(path.join(verdicts, "gauge", "carried.json"), {
  block: "gauge",
  definition: today.definition,
  checklist: today.checklist,
  judge: { vendor: "openai", model: "carried" },
  date: "2026-12-03",
  images: { clinical: pngHash(path.join(fresh, "state", "images", "gauge-clinical.png")) },
  answers: { clinical: { "gauge.rule": { answer: "yes", evidence: "Dark band text on a pale fill." } } },
})
const judgedOn = (png) => {
  rmSync(judgeFolder, { recursive: true, force: true })
  freezeFixture([{ ...moved, definition: "sha256:before" }])
  writeFileSync(path.join(judgeFolder, "images", "gauge-clinical.png"), png)
  const manifest = JSON.parse(readFileSync(path.join(judgeFolder, "manifest.json"), "utf8"))
  manifest.imageHashes["gauge-clinical.png"] = pngHash(path.join(judgeFolder, "images", "gauge-clinical.png"))
  writeJson(path.join(judgeFolder, "manifest.json"), manifest)
  writeJson(answerFile, {
    "gauge-clinical.png": {
      "gauge.rule": { answer: "yes", evidence: "The band label reads clearly on its fill." },
      "gauge.gone": { answer: "yes", evidence: "An answer to a rule that left the checklist." },
    },
  })
  return () =>
    recordAnswers({
      folder: judgeFolder,
      answersFile: answerFile,
      vendor: "anthropic",
      model: "claude-opus-5-5",
      verdictsDir: verdicts,
      answerIssues,
      currentSheet: () => today,
      freshRoot: fresh,
      tolerance: { channelDelta: 8, maxPercent: 0.1 },
    })
}
const boundHash = pngHash(path.join(fresh, "state", "images", "gauge-clinical.png"))
const identical = judgedOn(bound)()
assert.deepEqual(identical.skipped, [
  { image: "gauge-clinical.png", rule: "gauge.gone", why: "the rule left the checklist" },
])
assert.deepEqual(stored("gauge/claude-opus-5-5.json").images, { clinical: boundHash })
assert.equal(stored("gauge/claude-opus-5-5.json").imageDiffs, undefined)
rmSync(path.join(verdicts, "gauge", "claude-opus-5-5.json"))
judgedOn(softened)()
const diff = stored("gauge/claude-opus-5-5.json").imageDiffs.clinical
assert.equal(diff.freshHash, boundHash)
assert.notEqual(diff.judgedHash, boundHash)
assert.equal(diff.channelDelta, 8)
assert.equal(diff.percentOverDelta, 0)
assert.deepEqual(stored("gauge/claude-opus-5-5.json").images, { clinical: boundHash })
rmSync(path.join(verdicts, "gauge", "claude-opus-5-5.json"))
assert.throws(judgedOn(reworded), /gauge-clinical\.png changed beyond the pixel tolerance since it was judged/)
assert.equal(existsSync(path.join(verdicts, "gauge", "claude-opus-5-5.json")), false)

const reordered = { ...today, rules: [...moved.rules].reverse(), checklist: "sha256:reordered" }
const sameSet = { ...today, rules: [...moved.rules], checklist: "sha256:same-set" }
rmSync(judgeFolder, { recursive: true, force: true })
freezeFixture([{ ...reordered, definition: today.definition }])
writeJson(answerFile, {
  "gauge-clinical.png": {
    "gauge.rule": { answer: "yes", evidence: "The band label reads clearly on its fill." },
    "gauge.gone": { answer: "yes", evidence: "The dropped rule's band reads clearly." },
  },
})
const recordAs = (current) => () =>
  recordAnswers({
    folder: judgeFolder,
    answersFile: answerFile,
    vendor: "anthropic",
    model: "claude-opus-5-5",
    verdictsDir: verdicts,
    answerIssues,
    currentSheet: () => current,
    dryRun: true,
  })
assert.equal(recordAs(sameSet)().problems.length, 0, "the same rules in another order ask the same questions")
const onlyGone = { ...today, rules: [moved.rules[1]] }
rmSync(judgeFolder, { recursive: true, force: true })
freezeFixture([{ ...moved, definition: today.definition, asks: { clinical: ["gauge.gone"] } }])
writeJson(answerFile, {
  "gauge-clinical.png": { "gauge.gone": { answer: "yes", evidence: "The dropped rule's band reads clearly." } },
})
const gone = recordAnswers({
  folder: judgeFolder,
  answersFile: answerFile,
  vendor: "anthropic",
  model: "claude-opus-5-5",
  verdictsDir: verdicts,
  answerIssues,
  currentSheet: () => today,
  dryRun: true,
})
assert.deepEqual(gone.skipped, [
  { image: "gauge-clinical.png", rule: "gauge.gone", why: "the rule left the checklist" },
])
assert.equal(onlyGone.rules.length, 1)

const outside = path.join(root, "answers-at-run-root.json")
writeJson(outside, {
  "gauge-clinical.png": { "gauge.gone": { answer: "yes", evidence: "The dropped rule's band reads clearly." } },
})
const recordOutside = (extra) => () =>
  recordAnswers({
    folder: judgeFolder,
    answersFile: outside,
    vendor: "anthropic",
    model: "claude-opus-5-5",
    verdictsDir: verdicts,
    answerIssues,
    currentSheet: () => today,
    ...extra,
  })
for (const dryRun of [true, false])
  assert.throws(recordOutside({ dryRun }), /answers file is outside .*judges.*--answers-outside/)
assert.equal(existsSync(path.join(verdicts, "gauge", "claude-opus-5-5.json")), false)
assert.equal(recordOutside({ dryRun: true, answersOutside: true })().skipped.length, 1)
assert.throws(
  () =>
    recordAnswers({
      folder: judgeFolder,
      answersFile: path.join(judgeFolder, "..", "judges-other", "answers.json"),
      vendor: "anthropic",
      model: "claude-opus-5-5",
      verdictsDir: verdicts,
      answerIssues,
      currentSheet: () => today,
      dryRun: true,
    }),
  /answers file is outside/,
)
