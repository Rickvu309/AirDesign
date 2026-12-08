import assert from "node:assert/strict"
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"

import {
  blindBatches,
  compareResult,
  countedJudges,
  freezeOrder,
  majorityGrade,
  plantedPass,
  readOrder,
} from "./judge-grade.mjs"

const subjects = Array.from({ length: 61 }, (_, index) => ({ name: `secret-${index}`, images: 1 }))
const blind = blindBatches(subjects, { seed: "a", anchors: 4 })
assert.deepEqual(blindBatches(subjects, { seed: "a", anchors: 4 }), blind)
assert.notDeepEqual(blindBatches(subjects, { seed: "b", anchors: 4 }), blind)
assert.deepEqual(
  blind
    .flat()
    .filter(({ subject }) => subject)
    .map(({ subject }) => subject.name)
    .sort(),
  subjects.map(({ name }) => name).sort(),
)
for (const batch of blind) {
  assert(batch.reduce((sum, { images }) => sum + images, 4) <= 30)
  assert.equal(batch.filter(({ plant }) => plant).length, 4)
  assert(batch.every(({ id }) => /^[a-f0-9]{12}$/.test(id)))
}
assert.throws(() => blindBatches([{ images: 21 }], { anchors: 4 }), /image budget/)
const comparisons = blindBatches(
  subjects.map((subject) => ({ ...subject, images: 2 })),
  { seed: "pair", anchors: 3 },
)
assert(comparisons.every((batch) => batch.reduce((sum, { images }) => sum + images, 3) <= 30))
assert.deepEqual(new Set(comparisons.flat().map(({ preferred }) => preferred)), new Set(["left", "right"]))
assert.equal(new Set(blind.flat().map(({ id }) => id)).size, blind.flat().length)
assert.equal(majorityGrade(["Ready", "Close", "Weak"]), "Close")
assert.equal(majorityGrade(["Ready", "Weak", "Ready"]), "Ready")
assert.equal(majorityGrade(["Ready", "Weak"]), "Close")
assert.equal(majorityGrade(["Ready"]), undefined)
assert.deepEqual(
  countedJudges(
    new Map([
      ["anthropic", "claude"],
      ["openai", "codex"],
      ["xai", "grok"],
      ["google", "neon"],
    ]),
  ),
  ["claude", "codex", "grok"],
)
assert.deepEqual(
  countedJudges(
    new Map([
      ["anthropic", "claude"],
      ["openai", "codex"],
      ["google", "neon"],
    ]),
  ),
  ["claude", "codex", "neon"],
)
assert.deepEqual(
  countedJudges(
    new Map([
      ["anthropic", "claude"],
      ["openai", "codex"],
      ["google", "neon"],
      ["tencent", "hy4"],
    ]),
  ),
  ["claude", "codex", "neon"],
)
assert.deepEqual(
  countedJudges(
    new Map([
      ["anthropic", "claude"],
      ["xai", "grok"],
      ["tencent", "hy4"],
    ]),
  ),
  ["claude", "grok"],
)
assert.equal(plantedPass(1, 10), true)
assert.equal(plantedPass(1, 9), false)
assert.equal(plantedPass(0, 1), true)
const orderFolder = mkdtempSync(path.join(os.tmpdir(), "judge-grade-test-"))
process.on("exit", () => rmSync(orderFolder, { recursive: true, force: true }))
const order = { part: ["label", "header"], block: ["bar"] }
freezeOrder(orderFolder, order)
freezeOrder(orderFolder, order)
assert.deepEqual(readOrder(orderFolder), order)
assert.throws(() => freezeOrder(orderFolder, { ...order, part: [...order.part].reverse() }), /frozen order differs/)
const orderFile = path.join(orderFolder, "order.json")
writeFileSync(orderFile, readFileSync(orderFile, "utf8").replace("header", "caption"))
assert.throws(() => readOrder(orderFolder), /frozen order was edited/)
const partVotes = [{ prefer: "after" }, { prefer: "after" }, { prefer: "before" }]
const blockVotes = (before, after) => partVotes.map(({ prefer }) => ({ prefer, before, after }))
const comparison = (votes) =>
  compareResult([
    { kind: "part", votes: partVotes },
    { kind: "block", votes },
  ])
assert.equal(comparison(blockVotes("Close", "Ready")), "pass")
assert.equal(comparison(blockVotes("Ready", "Close")), "fail")
assert.equal(comparison(blockVotes("Close", "Ready").slice(0, 1)), "incomplete")
assert.equal(comparison(blockVotes("Close", "Ready").slice(0, 2)), "pass")
assert.equal(comparison(blockVotes("Close", "Ready").map((vote) => ({ ...vote, prefer: "before" }))), "fail")
assert.equal(
  comparison(
    blockVotes("Ready", "Close").map(({ prefer }, index) => ({
      prefer,
      before: ["Ready", "Ready", "Close"][index],
      after: ["Ready", "Close", "Weak"][index],
    })),
  ),
  "fail",
)

const unseen = (prefers) => prefers.map((prefer) => ({ prefer, before: "Close", after: "Close" }))
assert.equal(
  compareResult([
    { kind: "part", votes: partVotes },
    { kind: "block", votes: unseen(["same", "same"]) },
  ]),
  "pass",
)
assert.equal(
  compareResult([
    { kind: "part", votes: partVotes },
    { kind: "block", votes: unseen(["same"]) },
  ]),
  "incomplete",
)
assert.equal(
  compareResult([
    { kind: "part", votes: partVotes },
    { kind: "block", votes: unseen(["same", "before"]) },
  ]),
  "fail",
)
assert.equal(compareResult([{ kind: "part", votes: unseen(["same", "same", "same"]) }]), "fail")
assert.equal(
  compareResult([
    { kind: "part", votes: partVotes },
    { kind: "block", votes: unseen(["same", "same"]).map((vote) => ({ ...vote, after: "Weak" })) },
  ]),
  "fail",
)

console.log("judge-grade tests passed")
