import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

import { conditionOf } from "../../packages/taste/src/testing/verdict-evidence.ts"
import { judgeText } from "./judge-sheet.mjs"

const alone = { block: "kpi", format: "wide", styles: ["standard"], rules: [{ id: "kpi.rule", rule: "Is it clear?" }] }
const qualifying = { ...alone, block: "callout-box", companion: { block: "column", h: 440, props: {} } }
assert.equal(
  judgeText([alone], conditionOf).split("\n")[0],
  "If any file named below is missing, stop and report it; do not answer.",
)
assert.equal(judgeText([alone], conditionOf).includes("content above the block"), false)
assert.equal(judgeText([qualifying], conditionOf).includes("Judge only the block `images.json` names"), true)
assert.match(judgeText([alone], conditionOf), /A bare denial such as "No stacked bars\." is refused/)
assert.match(judgeText([alone], conditionOf), /Write evidence specific to this image/)

const listCard = JSON.parse(
  readFileSync(new URL("../../packages/taste/files/cards/list-item.json", import.meta.url), "utf8"),
)
const unordered = listCard.rules.find(({ id }) => id === "list-item-unordered")
const numbered = { ...alone, block: "list", variant: "number", rules: [unordered] }
const bullet = { ...numbered, variant: "bullet", defaultSample: true }
assert.match(judgeText([numbered], conditionOf), /Only with unordered\./)
assert.doesNotMatch(judgeText([bullet], conditionOf), /Only with unordered/)
const keyed = {
  ...numbered,
  block: "quiz-question",
  variant: undefined,
  itemOrder: { kind: "keyed", reason: "Letters name each answer choice." },
}
assert.match(
  judgeText([keyed], conditionOf),
  /List markers on quiz-question are keyed: Letters name each answer choice\./,
)
assert.doesNotMatch(judgeText([numbered], conditionOf), /List markers on/)

const labeled = { ...alone, block: "press-mentions", labelContext: "Each bold name identifies the outlet." }
assert.match(
  judgeText([labeled], conditionOf),
  /## Rules for press-mentions\n\nEach bold name identifies the outlet\.\n\n\| Rule id \|/,
)

console.log("judge-sheet tests passed")
