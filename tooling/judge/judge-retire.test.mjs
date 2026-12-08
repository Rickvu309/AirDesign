import assert from "node:assert/strict"
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { test } from "node:test"

import { retireVerdicts, writeJson } from "./judge-record.mjs"

const root = mkdtempSync(path.join(os.tmpdir(), "judge-retire-test-"))
process.on("exit", () => rmSync(root, { recursive: true, force: true }))

const hash = (name) => `sha256:${name.repeat(64).slice(0, 64)}`
const sheet = {
  block: "cycle",
  format: "wide",
  styles: ["clinical", "midnight"],
  definition: hash("d"),
  checklist: hash("c"),
  rules: [
    { id: "cycle.key", rule: "If steps differ in colour, does a key say why?" },
    { id: "cycle.order", rule: "Do the steps run clockwise?" },
  ],
}
const currentSheet = ({ block, format, variant }) =>
  block === "cycle" && format === "wide" && variant === undefined ? sheet : undefined
const answer = (evidence) => ({ answer: "yes", evidence })

let counter = 0
const fixture = () => {
  const verdictsDir = path.join(root, `verdicts-${counter++}`)
  mkdirSync(path.join(verdictsDir, "cycle"), { recursive: true })
  const file = (model, extra = {}) => {
    writeJson(path.join(verdictsDir, "cycle", `${model}.json`), {
      block: "cycle",
      definition: hash("o"),
      checklist: hash("p"),
      judge: { vendor: model === "sonnet" ? "anthropic" : "openai", model },
      date: "2026-12-01",
      images: { clinical: hash("1"), midnight: hash("2") },
      answers: {
        clinical: { "cycle.key": answer("Hub is named."), "cycle.order": answer("Clockwise from top.") },
        midnight: { "cycle.key": answer("Hub is named on navy."), "cycle.order": answer("Clockwise again.") },
      },
      ...extra,
    })
  }
  const stored = (model) => JSON.parse(readFileSync(path.join(verdictsDir, "cycle", `${model}.json`), "utf8"))
  const retire = (extra = {}) =>
    retireVerdicts({
      verdictsDir,
      sheet: "cycle",
      model: "sonnet",
      reason: "superseded by a fresh review",
      currentSheet,
      date: "2026-12-03",
      ...extra,
    })
  return { verdictsDir, file, stored, retire }
}

test("retire moves every live answer and image binding into one history entry and empties the file", () => {
  const { file, stored, retire } = fixture()
  file("sonnet", { history: [{ definition: hash("a"), checklist: hash("b"), date: "2026-11-30", answers: {} }] })
  const before = stored("sonnet")
  const result = retire()
  assert.deepEqual(result, [{ file: "cycle/sonnet.json", answers: 4 }])
  const after = stored("sonnet")
  assert.deepEqual(after.answers, {})
  assert.deepEqual(after.images, {})
  assert.equal(after.definition, sheet.definition)
  assert.equal(after.checklist, sheet.checklist)
  assert.equal(after.date, "2026-12-03")
  assert.deepEqual(after.judge, before.judge)
  assert.equal(after.history.length, 2)
  assert.deepEqual(after.history[0], before.history[0])
  assert.deepEqual(after.history[1], {
    definition: before.definition,
    checklist: before.checklist,
    images: before.images,
    date: "2026-12-03",
    answers: before.answers,
    retired: ["clinical", "midnight"].flatMap((style) =>
      ["cycle.key", "cycle.order"].map((rule) => ({
        style,
        rule,
        reasons: ["superseded by a fresh review"],
        settledBy: [],
      })),
    ),
  })
})

test("retire keeps the judges' other files and carries majority decisions into history", () => {
  const { file, stored, retire } = fixture()
  file("sonnet", {
    decisions: { "cycle.key": { decidedBy: "majority", judges: ["sonnet", "gpt"], reason: "Named hub." } },
  })
  file("gpt")
  const gpt = stored("gpt")
  retire()
  assert.deepEqual(stored("gpt"), gpt)
  const after = stored("sonnet")
  assert.equal(after.decisions, undefined)
  assert.deepEqual(after.history.at(-1).decisions, {
    "cycle.key": { decidedBy: "majority", judges: ["sonnet", "gpt"], reason: "Named hub." },
  })
})

test("a retired file is current for the sheet and holds no answer from that judge", () => {
  const { file, stored, retire } = fixture()
  file("sonnet")
  file("gpt")
  const answersIn = (model) =>
    Object.values(stored(model).answers).reduce((count, rules) => count + Object.keys(rules).length, 0)
  assert.deepEqual([answersIn("sonnet"), answersIn("gpt")], [4, 4])
  retire()
  assert.deepEqual([answersIn("sonnet"), answersIn("gpt")], [0, 4])
  assert.deepEqual([stored("sonnet").definition, stored("sonnet").checklist], [sheet.definition, sheet.checklist])
})

test("retiring an empty file refuses and leaves it alone", () => {
  const { file, stored, retire } = fixture()
  file("sonnet")
  retire()
  const emptied = stored("sonnet")
  assert.throws(retire, /cycle has no answers from sonnet to retire/)
  assert.deepEqual(stored("sonnet"), emptied)
})

test("retire refuses a missing reason, an unknown sheet and an unknown model", () => {
  const { file, stored, retire } = fixture()
  file("sonnet")
  const before = stored("sonnet")
  assert.throws(() => retire({ reason: "  " }), /Give --reason/)
  assert.throws(() => retire({ reason: undefined }), /Give --reason/)
  assert.throws(() => retire({ sheet: "pie" }), /pie has no verdict file/)
  assert.throws(() => retire({ sheet: "cycle--ring" }), /cycle--ring has no verdict file/)
  assert.throws(() => retire({ model: "opus" }), /cycle has no verdict from opus/)
  assert.throws(() => retire({ model: " " }), /Give a judge model/)
  assert.deepEqual(stored("sonnet"), before)
})

test("retire refuses a sheet the catalog no longer draws", () => {
  const { file, stored, retire } = fixture()
  file("sonnet")
  const before = stored("sonnet")
  assert.throws(() => retire({ currentSheet: () => undefined }), /cycle is not a sheet the catalog draws/)
  assert.deepEqual(stored("sonnet"), before)
})

test("retire reaches a named variant by its sheet name", () => {
  const { verdictsDir, stored, retire } = fixture()
  writeJson(path.join(verdictsDir, "cycle", "sonnet--ring.json"), {
    block: "cycle",
    variant: "ring",
    definition: hash("o"),
    checklist: hash("p"),
    judge: { vendor: "anthropic", model: "sonnet" },
    date: "2026-12-01",
    images: { clinical: hash("1") },
    answers: { clinical: { "cycle.key": answer("Ring hub.") } },
  })
  const ring = { ...sheet, variant: "ring" }
  const result = retire({
    sheet: "cycle--ring",
    currentSheet: ({ variant }) => (variant === "ring" ? ring : undefined),
  })
  assert.deepEqual(result, [{ file: "cycle/sonnet--ring.json", answers: 1 }])
  const after = JSON.parse(readFileSync(path.join(verdictsDir, "cycle", "sonnet--ring.json"), "utf8"))
  assert.equal(after.variant, "ring")
  assert.deepEqual(after.answers, {})
  assert.throws(() => stored("sonnet"), /ENOENT/)
})
