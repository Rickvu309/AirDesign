import { describe, expect, it } from "vitest"

import type { Sheet } from "./cards.js"
import { type Filed, standing } from "./verdicts.js"

const sheet: Sheet = {
  block: "kpi",
  format: "wide",
  styles: ["neutral", "midnight"],
  definition: "sha256:block",
  checklist: "sha256:rules",
  rules: [
    { card: "kpi", id: "kpi-unit", rule: "Does each figure show its unit?" },
    { card: "label", id: "label-horizontal", rule: "Is label text horizontal?" },
  ],
  props: {},
}
const judges = {
  sonnet: { vendor: "anthropic", model: "claude-sonnet" },
  opus: { vendor: "anthropic", model: "claude-opus" },
  codex: { vendor: "openai", model: "gpt-6.2-sol" },
  hunyuan: { vendor: "tencent", model: "hy4-flash" },
}
const verdict = (
  judge: keyof typeof judges,
  no: readonly string[] = [],
  change: Partial<Filed["verdict"]> = {},
): Filed => ({
  file: `kpi/${judge}.json`,
  verdict: {
    block: "kpi",
    definition: sheet.definition,
    checklist: sheet.checklist,
    judge: judges[judge],
    date: "2026-11-29",
    answers: Object.fromEntries(
      sheet.styles.map((style) => [
        style,
        Object.fromEntries(
          sheet.rules.map(({ id }) => [
            id,
            no.includes(`${style}/${id}`)
              ? { answer: "no", evidence: `${id} broken in ${style}` }
              : { answer: "yes", evidence: "seen" },
          ]),
        ),
      ]),
    ),
    ...change,
  },
})

describe("a block's standing with its judges", () => {
  it("passes when judges of two vendors say yes to every rule in every style", () => {
    expect(standing(sheet, [verdict("sonnet"), verdict("codex")])).toEqual([])
  })

  it("fails with judges of one vendor only", () => {
    expect(standing(sheet, [verdict("sonnet"), verdict("opus")])).toEqual([
      "kpi needs current verdicts from judges of two vendors; it has claude-sonnet, claude-opus.",
    ])
  })

  it("fails a verdict given for another block definition or checklist, so a changed block is judged again", () => {
    const changed = verdict("codex", [], { definition: "sha256:older" })
    expect(standing(sheet, [verdict("sonnet"), changed, verdict("hunyuan")])).toEqual([
      "kpi/codex.json is stale: the block's drawing or its checklist changed after gpt-6.2-sol judged it. Judge it again and replace the file.",
    ])
    expect(standing(sheet, [verdict("sonnet"), verdict("codex", [], { checklist: "sha256:older" })])).toHaveLength(2)
  })

  it("fails a split until a third judge breaks it, and passes once a yes from a second vendor wins", () => {
    const split = [verdict("sonnet"), verdict("codex", ["midnight/kpi-unit"])]
    expect(standing(sheet, split)).toEqual([
      "kpi-unit in midnight is split (gpt-6.2-sol: kpi-unit broken in midnight). Add a verdict from a third judge.",
    ])
    expect(standing(sheet, [...split, verdict("hunyuan")])).toEqual([])
  })

  it("fails a split broken by a judge of the same vendor as the only yes", () => {
    expect(
      standing(sheet, [verdict("sonnet"), verdict("codex", ["neutral/label-horizontal"]), verdict("opus")]),
    ).toEqual([
      "label-horizontal in neutral has a yes from one vendor only (gpt-6.2-sol: label-horizontal broken in neutral).",
    ])
  })

  it("fails a rule both judges answer no, naming their evidence", () => {
    expect(standing(sheet, [verdict("sonnet", ["neutral/kpi-unit"]), verdict("codex", ["neutral/kpi-unit"])])).toEqual([
      "kpi-unit fails in neutral (claude-sonnet: kpi-unit broken in neutral; gpt-6.2-sol: kpi-unit broken in neutral).",
    ])
  })

  it("fails a verdict that leaves a rule unanswered", () => {
    const partial = verdict("codex")
    const answers = { ...partial.verdict.answers, midnight: {} }
    expect(standing(sheet, [verdict("sonnet"), { ...partial, verdict: { ...partial.verdict, answers } }])).toEqual([
      "gpt-6.2-sol gave no yes or no to kpi-unit in midnight.",
      "gpt-6.2-sol gave no yes or no to label-horizontal in midnight.",
    ])
  })
})

it("requires two vendors for the specific variant even when the default drawing hash matches", () => {
  const variant = { ...sheet, variant: "row" }
  const filed = [verdict("sonnet"), verdict("codex"), verdict("hunyuan", [], { variant: "row" })]
  expect(standing(variant, filed)).toEqual([
    "kpi (row) needs current verdicts from judges of two vendors; it has hy4-flash.",
  ])
  expect(standing(variant, [...filed, verdict("sonnet", [], { variant: "row" })])).toEqual([])
})
