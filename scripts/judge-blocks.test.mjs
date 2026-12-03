import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"

import { commitFolder, judgingCommit, planBatches, restamped, sheetsFor } from "./judge-blocks.mjs"
import { answerIssues, conditionOf } from "../packages/taste/src/testing/verdict-evidence.ts"
import { pngHash, recordAnswers, writeJson } from "./judge-record.mjs"
import { imageOf, judgeText, requested, sheetName } from "./judge-sheet.mjs"

const roots = []
process.on("exit", () => {
  for (const root of roots) rmSync(root, { recursive: true, force: true })
})

const required = ["images", "images/kpi-standard.png", "images.json", "judge.md", "manifest.json"]
const destination = () => {
  const root = mkdtempSync(path.join(os.tmpdir(), "judge-blocks-test-"))
  roots.push(root)
  return path.join(root, "judges")
}
const write = (folder, files) => {
  mkdirSync(folder, { recursive: true })
  for (const file of files) {
    const target = path.join(folder, file)
    mkdirSync(path.dirname(target), { recursive: true })
    if (file === "images") mkdirSync(target, { recursive: true })
    else writeFileSync(target, file)
  }
}
const complete = async (folder, existed = false) => {
  await commitFolder(folder, async (partial) => {
    assert.equal(existsSync(folder), existed, "the destination appears before the render finishes")
    assert.equal(existsSync(partial), true, "the render has no partial folder")
    write(partial, required)
    return required
  })
}

const fresh = destination()
await complete(fresh)
assert.equal(existsSync(`${fresh}.partial`), false, "the partial folder remains after a commit")
assert.deepEqual(readdirSync(fresh).sort(), ["images", "images.json", "judge.md", "manifest.json"])
for (const file of required) {
  assert.equal(existsSync(path.join(fresh, file)), true, `${file} was not committed`)
  if (file !== "images") assert.equal(readFileSync(path.join(fresh, file), "utf8"), file)
}

const empty = destination()
mkdirSync(empty)
await complete(empty, true)
assert.equal(existsSync(empty), true, "an existing empty folder cannot hold the render")

const occupied = destination()
write(occupied, ["keep.txt"])
let called = false
await assert.rejects(
  commitFolder(occupied, () => {
    called = true
    return required
  }),
  /already contains files/,
)
assert.equal(called, false, "a render starts in an occupied destination")
assert.deepEqual(readdirSync(occupied), ["keep.txt"])
assert.equal(existsSync(`${occupied}.partial`), false)

const incomplete = destination()
await assert.rejects(
  commitFolder(incomplete, (partial) => {
    write(partial, ["images"])
    return required
  }),
  /missing images\/kpi-standard\.png, images\.json, judge\.md, manifest\.json/,
)
assert.equal(existsSync(incomplete), false, "an incomplete render becomes visible")
assert.equal(existsSync(`${incomplete}.partial`), false, "an incomplete partial folder remains")

const failed = destination()
const failure = new Error("render failed")
await assert.rejects(
  commitFolder(failed, (partial) => {
    write(partial, required)
    throw failure
  }),
  (error) => error === failure,
)
assert.equal(existsSync(failed), false)
assert.equal(existsSync(`${failed}.partial`), false, "a failed partial folder remains")

const raced = destination()
await assert.rejects(
  commitFolder(raced, (partial) => {
    write(partial, required)
    write(raced, ["raced.txt"])
    return required
  }),
  /already contains files/,
)
assert.deepEqual(readdirSync(raced), ["raced.txt"], "a destination filled during rendering is overwritten")
assert.equal(existsSync(`${raced}.partial`), false)

const stale = destination()
write(`${stale}.partial`, ["keep.txt"])
await assert.rejects(
  commitFolder(stale, () => required),
  /already exists/,
)
assert.deepEqual(readdirSync(`${stale}.partial`), ["keep.txt"], "an existing partial folder is deleted")
assert.equal(existsSync(stale), false)

const alone = { block: "kpi", format: "wide", styles: ["standard"], rules: [{ id: "kpi.rule", rule: "Is it clear?" }] }
const qualifying = { ...alone, block: "callout-box", companion: { block: "column", h: 440, props: {} } }

const sheets = [
  {
    ...alone,
    definition: "sha256:tree",
    checklist: "sha256:rules",
    styles: ["standard", "editorial"],
    rules: [
      ...alone.rules,
      { id: "number.rule", rule: "Is the number legible?" },
      { id: "label.rule", rule: "Does it have a label?" },
    ],
  },
  {
    ...qualifying,
    definition: "sha256:callout",
    checklist: "sha256:callout-rules",
    rules: [{ id: "callout.rule", rule: "Does it qualify the chart?" }],
  },
]
const variants = [sheets[0], { ...sheets[0], variant: "row" }]
const choices = {
  names: ["kpi", "callout-box"],
  sheetsOf: (name) => (name === "kpi" ? variants : [sheets[1]]),
  sheetOf: (name, variant) => variants.find((sheet) => sheet.block === name && sheet.variant === variant),
}
assert.deepEqual(sheetsFor({ ...choices, selectors: ["callout-box", "kpi--row"] }), [sheets[1], variants[1]])
assert.deepEqual(sheetsFor({ ...choices, selectors: ["kpi", "kpi--row"] }), variants)
assert.deepEqual(sheetsFor({ ...choices, selectors: ["kpi"], variant: "row" }), [variants[1]])
assert.match(judgeText(sheets, conditionOf), /Folder total: 7 answers/)

const pair = { block: "kpi", image: "kpi-standard.png", rule: "label.rule" }
const catalog = {
  blocks: new Map([["kpi", { need: "prove" }]]),
  sheetOf: (name, _format, variant) => choices.sheetOf(name, variant),
}
const [{ name, sheets: partial }] = planBatches([pair], catalog)
assert.equal(name, "prove")
const prompt = judgeText(partial, conditionOf)
assert.match(prompt, /Folder total: 1 answers/)
assert.match(prompt, /label.rule/)
assert.doesNotMatch(prompt, /kpi-editorial.png|kpi.rule|number.rule/)
assert.throws(() => planBatches([pair, pair], catalog), /distinct rule ids/)

const judgeFolder = destination()
const answerFile = path.join(judgeFolder, "answers.json")
const verdicts = path.join(judgeFolder, "..", "packages/taste/files/verdicts")
const freezeFixture = (sheets) => {
  const images = {}
  const imageHashes = {}
  mkdirSync(path.join(judgeFolder, "images"), { recursive: true })
  for (const sheet of sheets) {
    for (const [style] of requested(sheet, sheet.asks)) {
      const image = imageOf(sheet, style)
      images[image] = sheetName(sheet)
      const file = path.join(judgeFolder, "images", image)
      writeFileSync(file, image)
      imageHashes[image] = pngHash(file)
    }
  }
  writeJson(path.join(judgeFolder, "images.json"), images)
  writeJson(path.join(judgeFolder, "manifest.json"), { sheets, imageHashes })
  return imageHashes
}
const record = (answers, current = sheets) => {
  writeJson(answerFile, answers)
  return recordAnswers({
    folder: judgeFolder,
    answersFile: answerFile,
    vendor: "test",
    model: "judge",
    verdictsDir: verdicts,
    answerIssues,
    currentSheet: ({ block, variant }) => current.find((sheet) => sheet.block === block && sheet.variant === variant),
  })
}
const yes = { answer: "yes", evidence: "A large number sits above its label." }
const fullKpi = { "kpi.rule": yes, "number.rule": yes, "label.rule": yes }
const editorial = { ...fullKpi, "number.rule": { answer: "yes", evidence: "White digits stand out on a dark card." } }
const fullAnswers = {
  "kpi-standard.png": fullKpi,
  "kpi-editorial.png": editorial,
  "callout-box-standard.png": { "callout.rule": yes },
}
const hashes = freezeFixture(sheets)
assert.throws(
  () => record({ ...fullAnswers, "kpi-editorial.png": { "kpi.rule": yes } }),
  /kpi-editorial\.png: expected 3 answers, got 1\. Missing rule ids: number\.rule, label\.rule\./,
)
assert.throws(
  () => record({ ...fullAnswers, "kpi-editorial.png": { ...editorial, "extra.rule": yes } }),
  /kpi-editorial\.png: expected 3 answers, got 4\./,
)
assert.throws(() => record({ ...fullAnswers, "kpi-editorial.png": fullKpi }), /number\.rule: repeated-evidence/)
assert.equal(existsSync(verdicts), false)

const png = path.join(judgeFolder, "images/kpi-editorial.png")
writeFileSync(png, "changed bytes")
assert.throws(() => record(fullAnswers), /does not match the frozen index and PNG hash/)
writeFileSync(png, "kpi-editorial.png")

record(fullAnswers)
const stored = (relative) => JSON.parse(readFileSync(path.join(verdicts, relative), "utf8"))
const recorded = stored("kpi/judge.json")
assert.equal(recorded.definition, sheets[0].definition)
assert.equal(recorded.checklist, sheets[0].checklist)
assert.deepEqual(recorded.images, { standard: hashes["kpi-standard.png"], editorial: hashes["kpi-editorial.png"] })
assert.deepEqual(recorded.answers, { standard: fullKpi, editorial })
assert.equal(existsSync(path.join(verdicts, "callout-box/judge.json")), true)

freezeFixture(partial)
const replacement = { answer: "yes", evidence: "Nordics gross margin is printed under 41%." }
assert.throws(() => record({ "kpi-standard.png": fullKpi }), /Unexpected rule ids/)
record({ "kpi-standard.png": { "label.rule": replacement } })
const updated = stored("kpi/judge.json")
assert.deepEqual(updated.answers, { standard: { ...fullKpi, "label.rule": replacement }, editorial })
assert.deepEqual(updated.history[0].answers, { standard: { "label.rule": yes } })
assert.deepEqual(updated.history[0].images, recorded.images)

const changed = {
  ...sheets[0],
  checklist: "sha256:new-rules",
  rules: sheets[0].rules.map((rule, at) => (at === 0 ? { ...rule, rule: `${rule.rule} Now?` } : rule)),
}
assert.throws(
  () => record({ "kpi-standard.png": { "label.rule": replacement } }, [changed]),
  /checklist changed since rendering/,
)
freezeFixture([{ ...changed, asks: partial[0].asks }])
record({ "kpi-standard.png": { "label.rule": replacement } }, [changed])
const rejudged = stored("kpi/judge.json")
assert.deepEqual(rejudged.answers, { standard: { "label.rule": replacement } })
assert.deepEqual(rejudged.history[1].answers, updated.answers)

const unavailable = { answer: "n/a", evidence: "No number row is shown." }
const listCard = JSON.parse(
  readFileSync(new URL("../packages/taste/files/cards/list-item.json", import.meta.url), "utf8"),
)
const unordered = listCard.rules.find(({ id }) => id === "list-item-unordered")
const numbered = { ...alone, block: "list", variant: "number", rules: [unordered] }
const bullet = { ...numbered, variant: "bullet", defaultSample: true }
freezeFixture([numbered])
assert.throws(
  () =>
    record(
      { "list--number-standard.png": { [unordered.id]: { answer: "n/a", evidence: "The complaints are ranked." } } },
      [numbered],
    ),
  /list-item-unordered: absence-evidence-required/,
)
const dryRun = recordAnswers({
  folder: judgeFolder,
  answersFile: answerFile,
  vendor: "test",
  model: "judge",
  verdictsDir: verdicts,
  answerIssues,
  dryRun: true,
  currentSheet: () => numbered,
})
assert.deepEqual(
  dryRun.faults.map(({ rule, issues }) => [rule, issues]),
  [[unordered.id, ["absence-evidence-required"]]],
)
assert.equal(dryRun.asked, 1)
record(
  {
    "list--number-standard.png": {
      [unordered.id]: {
        answer: "n/a",
        evidence: "The five complaints are ranked from 42% down to 14%, so the list is ordered, not unordered.",
      },
    },
  },
  [numbered],
)
const { variants: _variants, when: _when, ...stripped } = unordered
freezeFixture([{ ...bullet, rules: [stripped] }])
assert.throws(
  () => record({ "list-standard.png": { [unordered.id]: unavailable } }, [bullet]),
  /list-item-unordered: applicable-na/,
  "rejects n/a after removing the rule's variant tag from the manifest",
)
for (const [evidence, reason] of [
  [" ", /blank-evidence/],
  ["There is no unordered list here", /absence-evidence/],
  ["No bars, not applicable.", /absence-evidence/],
]) {
  assert.throws(
    () => record({ "list-standard.png": { [unordered.id]: { answer: "yes", evidence } } }, [bullet]),
    reason,
  )
}
assert.equal(existsSync(path.join(verdicts, "list/judge.json")), false)
record({ "list-standard.png": { [unordered.id]: { answer: "yes", evidence: "Each row starts with a round dot." } } }, [
  bullet,
])

const history = mkdtempSync(path.join(os.tmpdir(), "judge-blocks-history-"))
roots.push(history)
const inHistory = (...args) => execFileSync("git", args, { cwd: history, encoding: "utf8" }).trim()
inHistory("init", "-q")
const verdictFile = "verdicts/kpi/judge.json"
const commitVerdict = (verdict, message) => {
  mkdirSync(path.join(history, "verdicts/kpi"), { recursive: true })
  writeFileSync(path.join(history, verdictFile), JSON.stringify(verdict))
  inHistory("add", ".")
  inHistory("-c", "user.name=judge", "-c", "user.email=judge@example.com", "commit", "-q", "-m", message)
  return inHistory("rev-parse", "HEAD")
}
const answers = { standard: { "kpi.rule": { answer: "yes", evidence: "one number, large" } } }
const judged = commitVerdict({ block: "kpi", definition: "sha256:tree", answers }, "Judge the KPI")
commitVerdict({ block: "kpi", definition: "sha256:tree-again", answers }, "Stamp the KPI again")
assert.equal(judgingCommit(verdictFile, history), judged, "a stamp that keeps the answers hides when they were written")
const judgedAgain = commitVerdict(
  {
    block: "kpi",
    definition: "sha256:tree-again",
    answers: { standard: { "kpi.rule": { answer: "no", evidence: "two" } } },
  },
  "Judge the KPI again",
)
assert.equal(judgingCommit(verdictFile, history), judgedAgain, "new answers are not taken as written then")

const verdict = { block: "kpi", definition: "sha256:tree", checklist: "sha256:rules", answers }
const drawing = { standard: { background: [], layers: [{ box: { x: 0, y: 0, w: 480, h: 120 }, children: [] }] } }
const taller = { standard: { background: [], layers: [{ box: { x: 0, y: 0, w: 480, h: 132 }, children: [] }] } }
const now = { definition: "sha256:drawing", checklist: verdict.checklist, drawings: drawing }
assert.deepEqual(
  restamped({
    verdict,
    filed: verdict,
    then: { own: "sha256:tree", definition: "sha256:drawing", drawings: drawing },
    now,
  }),
  { verdict: { ...verdict, definition: "sha256:drawing" } },
  "a verdict whose judged drawing is today's does not take today's definition",
)
assert.deepEqual(
  restamped({
    verdict,
    filed: verdict,
    then: { own: "sha256:tree", definition: "sha256:taller", drawings: taller },
    now,
  }),
  { stale: "standard.layers.0.box.h was 132, now 120" },
  "a verdict whose drawing moved since it was judged is not called stale with what moved",
)
assert.equal(
  "stale" in
    restamped({
      verdict,
      filed: { ...verdict, definition: "sha256:another-tree" },
      then: { own: "sha256:tree", definition: "sha256:drawing", drawings: drawing },
      now,
    }),
  true,
  "a verdict that did not hold its block's own definition when judged takes today's definition",
)

const keptRule = { card: "kpi", id: "kpi.rule", rule: "Is the number clear?" }
const droppedRule = { card: "label", id: "label.ons", rule: "Is the ONS label on one line?" }
const oldSheet = {
  own: verdict.definition,
  definition: verdict.definition,
  drawings: drawing,
  checklist: verdict.checklist,
  styles: ["standard", "editorial"],
  rules: [keptRule, droppedRule],
}
const scopedSheet = { ...oldSheet, checklist: "sha256:scoped", rules: [keptRule] }
const evidenceFrom = (vendor, dropped, editorial = dropped) => ({
  ...verdict,
  judge: { vendor },
  answers: {
    standard: { ...answers.standard, [droppedRule.id]: dropped },
    editorial: { ...answers.standard, [droppedRule.id]: editorial },
  },
})
const firstJudge = evidenceFrom("first", unavailable)
const secondJudge = evidenceFrom("second", { answer: "yes", evidence: "This rule does not apply." })
const scopeStamp = (peer, today = scopedSheet) =>
  restamped({ verdict: firstJudge, filed: firstJudge, then: oldSheet, now: today, peers: [firstJudge, peer] })

for (const accepted of [yes, { answer: "yes", evidence: "The one-line label reads ‘Not applicable’." }])
  assert.deepEqual(scopeStamp(evidenceFrom("second", unavailable, accepted)), {
    verdict: { ...firstJudge, checklist: scopedSheet.checklist },
  })
const failedRule = { answer: "no", evidence: "The label has two lines." }
assert.match(
  scopeStamp(evidenceFrom("second", unavailable, failedRule)).stale,
  /label\.ons was answered no by second in editorial/,
)
assert.match(scopeStamp(evidenceFrom("first", unavailable)).stale, /two vendors/)
const missingImage = { ...secondJudge, answers: { standard: secondJudge.answers.standard } }
assert.match(scopeStamp(missingImage).stale, /second in editorial/)
assert.match(scopeStamp(secondJudge, { ...scopedSheet, definition: "changed" }).stale, /drawing/)
assert.match(scopeStamp(secondJudge, { ...scopedSheet, rules: [{ ...keptRule, rule: "Changed?" }] }).stale, /subset/)
assert.deepEqual(scopeStamp(secondJudge), { verdict: { ...firstJudge, checklist: scopedSheet.checklist } })

const quantity = (text) => ({
  standard: { layers: [{ text: { lines: [{ runs: [{ text }] }] }, box: { w: 120 } }] },
})
const painted = {
  wide: { standard: [[[0, 5]]], "standard/dense": [[[0, 5]]] },
  standard: { standard: [[[0, 5]]], "standard/dense": [[[0, 5]]] },
}
const beforeSpace = { own: verdict.definition, definition: "sha256:regular", drawings: quantity("19 kW"), painted }
const afterSpace = {
  definition: "sha256:no-break",
  checklist: verdict.checklist,
  drawings: quantity("19\u00a0kW"),
  painted,
}
const carrySpace = (then, now) => restamped({ verdict, filed: verdict, then, now })
assert.deepEqual(
  carrySpace(beforeSpace, afterSpace),
  { verdict: { ...verdict, definition: afterSpace.definition }, noBreakSpaces: true },
  "only a new no-break space and the same painted lines carry a verdict",
)
const differentBox = quantity("19\u00a0kW")
differentBox.standard.layers[0].box.w = 121
assert.ok(carrySpace(beforeSpace, { ...afterSpace, drawings: differentBox }).stale, "a box change stays stale")
assert.deepEqual(
  carrySpace(
    { ...beforeSpace, paintedDrawing: beforeSpace.drawings },
    { ...afterSpace, drawings: differentBox, paintedDrawing: afterSpace.drawings },
  ),
  { verdict: { ...verdict, definition: afterSpace.definition }, noBreakSpaces: true },
  "the painted drawing can prove a space-only change when the estimate moved its box",
)
assert.ok(
  carrySpace(beforeSpace, { ...afterSpace, drawings: quantity("25\u00a0kW") }).stale,
  "changing the number stays stale",
)
assert.ok(
  carrySpace({ ...beforeSpace, drawings: afterSpace.drawings }, { ...afterSpace, drawings: beforeSpace.drawings })
    .stale,
  "replacing a no-break space with a regular space stays stale",
)
assert.ok(
  carrySpace(beforeSpace, {
    ...afterSpace,
    painted: {
      ...painted,
      standard: {
        ...painted.standard,
        "standard/dense": [
          [
            [0, 3],
            [3, 5],
          ],
        ],
      },
    },
  }).stale,
  "a line break in one other look and format stays stale",
)
assert.ok(carrySpace(beforeSpace, { ...afterSpace, painted: undefined }).stale, "unavailable paint stays stale")

console.log("judge-blocks tests passed")
