import assert from "node:assert/strict"
import { execFileSync, spawnSync } from "node:child_process"
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"

import { commitFolder, judgingCommit, restamped, sheetsFor } from "./judge-blocks.mjs"
import { judgeText } from "./judge-sheet.mjs"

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

const firstLine = "If any file named below is missing, stop and report it; do not answer."
assert.equal(
  judgeText([{ block: "kpi", styles: ["standard"], rules: [{ id: "kpi.rule", rule: "Is it clear?" }] }]).split("\n")[0],
  firstLine,
)
const alone = { block: "kpi", styles: ["standard"], rules: [{ id: "kpi.rule", rule: "Is it clear?" }] }
const qualifying = { ...alone, block: "callout-box", companion: { block: "column", h: 440, props: {} } }
assert.equal(judgeText([alone]).includes("content above the block"), false)
assert.equal(judgeText([qualifying]).includes("Judge only the block `images.json` names"), true)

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
  { ...qualifying, rules: [{ id: "callout.rule", rule: "Does it qualify the chart?" }] },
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

const judgeIntro = judgeText(sheets).split("## What to do")[0]
assert.match(judgeIntro, /kpi.*Answer all 3 rules for each of its 2 images: 3 x 2 answers/)
assert.match(judgeIntro, /callout-box.*Answer all 1 rule for each of its 1 image: 1 x 1 answers/)
assert.match(judgeIntro, /Folder total: 7 answers/)

const judgeFolder = destination()
const judgeScripts = path.join(judgeFolder, "..", "scripts")
mkdirSync(judgeFolder)
mkdirSync(judgeScripts)
for (const file of [
  "judge-blocks.mjs",
  "judge-restamp.mjs",
  "judge-sheet.mjs",
  "judge-spaces.mjs",
  "package-build.mjs",
]) {
  copyFileSync(fileURLToPath(new URL(file, import.meta.url)), path.join(judgeScripts, file))
}
writeFileSync(path.join(judgeFolder, "manifest.json"), JSON.stringify({ sheets }))
const answerFile = path.join(judgeFolder, "answers.json")
const verdicts = path.join(judgeFolder, "..", "packages/taste/files/verdicts")
const record = (answers) => {
  writeFileSync(answerFile, JSON.stringify(answers))
  return spawnSync(
    process.execPath,
    [
      path.join(judgeScripts, "judge-blocks.mjs"),
      "record",
      judgeFolder,
      answerFile,
      "--vendor",
      "test",
      "--model",
      "judge",
    ],
    { encoding: "utf8" },
  )
}
const yes = { answer: "yes", evidence: "A large number sits above its label." }
const fullKpi = { "kpi.rule": yes, "number.rule": yes, "label.rule": yes }
const fullAnswers = {
  "kpi-standard.png": fullKpi,
  "kpi-editorial.png": fullKpi,
  "callout-box-standard.png": { "callout.rule": yes },
}
const short = record({ ...fullAnswers, "kpi-editorial.png": { "kpi.rule": yes } })
assert.equal(short.status, 1, short.stderr)
assert.match(
  short.stderr,
  /kpi-editorial\.png: expected 3 answers, got 1\. Missing rule ids: number\.rule, label\.rule\./,
)
assert.equal(existsSync(verdicts), false)

const extra = record({ ...fullAnswers, "kpi-editorial.png": { ...fullKpi, "extra.rule": yes } })
assert.equal(extra.status, 1, extra.stderr)
assert.match(extra.stderr, /kpi-editorial\.png: expected 3 answers, got 4\./)
assert.equal(existsSync(verdicts), false)

const full = record(fullAnswers)
assert.equal(full.status, 0, full.stderr)
const recorded = JSON.parse(readFileSync(path.join(verdicts, "kpi/judge.json"), "utf8"))
assert.equal(recorded.definition, sheets[0].definition)
assert.equal(recorded.checklist, sheets[0].checklist)
assert.deepEqual(recorded.answers, { standard: fullKpi, editorial: fullKpi })
assert.equal(existsSync(path.join(verdicts, "callout-box/judge.json")), true)

const row = { ...sheets[0], variant: "row", rules: [{ ...alone.rules[0], variants: ["row"] }] }
writeFileSync(path.join(judgeFolder, "manifest.json"), JSON.stringify({ sheets: [row] }))
const unavailable = { answer: "n/a", evidence: "No number row is shown." }
const rowAnswers = Object.fromEntries(row.styles.map((style) => [`kpi--row-${style}.png`, { "kpi.rule": unavailable }]))
const refused = record(rowAnswers)
assert.equal(refused.status, 1, refused.stderr)
assert.match(refused.stderr, /kpi--row-standard\.png:.*Required rule ids: kpi\.rule/)
assert.equal(existsSync(path.join(verdicts, "kpi/judge--row.json")), false)
assert.match(judgeText([row]), /Required for this variant/)
const disguised = record({
  ...rowAnswers,
  "kpi--row-standard.png": { "kpi.rule": { answer: "yes", evidence: "This rule does not apply." } },
})
assert.match(disguised.stderr, /kpi--row-standard\.png:.*Required rule ids: kpi\.rule/)
const rowRecorded = record(
  Object.fromEntries(row.styles.map((style) => [`kpi--row-${style}.png`, { "kpi.rule": yes }])),
)
assert.equal(rowRecorded.status, 0, rowRecorded.stderr)
assert.equal(JSON.parse(readFileSync(path.join(verdicts, "kpi/judge--row.json"), "utf8")).variant, "row")

const listCard = JSON.parse(
  readFileSync(new URL("../packages/taste/files/cards/list-item.json", import.meta.url), "utf8"),
)
const unordered = listCard.rules.find(({ id }) => id === "list-item-unordered")
const numberedList = { ...alone, block: "list", variant: "number", rules: [unordered] }
const bulletList = { ...numberedList, variant: "bullet", defaultSample: true }
writeFileSync(path.join(judgeFolder, "manifest.json"), JSON.stringify({ sheets: [numberedList] }))
const numberedRecorded = record({
  "list--number-standard.png": { [unordered.id]: { answer: "n/a", evidence: "The complaints are ranked." } },
})
assert.equal(numberedRecorded.status, 0, numberedRecorded.stderr)
writeFileSync(path.join(judgeFolder, "manifest.json"), JSON.stringify({ sheets: [bulletList] }))
const bulletRefused = record({ "list-standard.png": { [unordered.id]: unavailable } })
assert.equal(bulletRefused.status, 1, bulletRefused.stderr)
assert.match(bulletRefused.stderr, /Required rule ids: list-item-unordered/)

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
