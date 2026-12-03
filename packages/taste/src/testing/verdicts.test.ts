import { describe, expect, it } from "vitest"

import { type Sheet, sheetOf } from "./cards.js"
import { auditSheet, type Filed, retireSettled, standing } from "./verdicts.js"

const citation = { source: { id: "source", section: "section" }, basis: "standard" } as const
const images = { neutral: `sha256:${"a".repeat(64)}`, midnight: `sha256:${"b".repeat(64)}` }

const sheet: Sheet = {
  block: "kpi",
  format: "wide",
  styles: ["neutral", "midnight"],
  definition: "sha256:block",
  checklist: "sha256:rules",
  rules: [
    { ...citation, card: "kpi", id: "kpi-unit", rule: "Does each figure show its unit?" },
    { ...citation, card: "label", id: "label-horizontal", rule: "Is label text horizontal?" },
  ],
  props: {},
}
const judges = {
  sonnet: { vendor: "anthropic", model: "claude-sonnet" },
  opus: { vendor: "anthropic", model: "claude-opus" },
  codex: { vendor: "openai", model: "gpt-6.2-sol" },
  hunyuan: { vendor: "tencent", model: "hy4-flash" },
  gemini: { vendor: "google", model: "gemini-4-hydrogen-high" },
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
    images,
    answers: Object.fromEntries(
      sheet.styles.map((style) => [
        style,
        Object.fromEntries(
          sheet.rules.map(({ id }) => [
            id,
            no.includes(`${style}/${id}`)
              ? { answer: "no", evidence: `${id} broken in ${style}` }
              : { answer: "yes", evidence: `${style} number above the title` },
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
      "label-horizontal in neutral lacks yes answers from two vendors (gpt-6.2-sol: label-horizontal broken in neutral).",
    ])
  })

  it("fails a rule both judges answer no, naming their evidence", () => {
    expect(standing(sheet, [verdict("sonnet", ["neutral/kpi-unit"]), verdict("codex", ["neutral/kpi-unit"])])).toEqual([
      "kpi-unit fails in neutral (claude-sonnet: kpi-unit broken in neutral; gpt-6.2-sol: kpi-unit broken in neutral).",
    ])
  })

  it("fails a pair that only one vendor answers", () => {
    const partial = verdict("codex")
    const answers = { ...partial.verdict.answers, midnight: {} }
    expect(standing(sheet, [verdict("sonnet"), { ...partial, verdict: { ...partial.verdict, answers } }])).toEqual([
      "kpi-unit in midnight needs valid answers from two vendors; it has claude-sonnet.",
      "label-horizontal in midnight needs valid answers from two vendors; it has claude-sonnet.",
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

it.each([
  ["n/a on an applicable rule", "n/a", "The entries use round bullets."],
  ["blank evidence", "yes", " "],
  ["evidence that denies the required unordered list", "yes", "There is no unordered list here"],
] as const)("refuses %s on the current bullet sheet", (_, answer, evidence) => {
  const bullet = sheetOf("list")
  const filed = (["sonnet", "codex"] as const).map((judge) =>
    verdict(judge, [], {
      block: bullet.block,
      definition: bullet.definition,
      checklist: bullet.checklist,
      images: Object.fromEntries(bullet.styles.map((style) => [style, images.neutral])),
      answers: Object.fromEntries(
        bullet.styles.map((style) => [
          style,
          Object.fromEntries(
            bullet.rules.map(({ id }) => [
              id,
              id === "list-item-unordered" ? { answer, evidence } : { answer: "yes", evidence: `${style} ${id}` },
            ]),
          ),
        ]),
      ),
    }),
  )
  expect(standing(bullet, filed).some((problem) => problem.includes("list-item-unordered"))).toBe(true)
})

it("counts n/a separately and needs agreement from two vendors for an out-of-variant rule", () => {
  const optional: Sheet = {
    ...sheet,
    rules: sheet.rules.map((rule) => ({ ...rule, variants: ["other"], when: "more than one figure" })),
  }
  const notApplicable = (judge: keyof typeof judges) =>
    verdict(judge, [], {
      answers: Object.fromEntries(
        sheet.styles.map((style) => [
          style,
          Object.fromEntries(
            sheet.rules.map(({ id }) => [
              id,
              { answer: "n/a", evidence: "This sample shows a single figure, 41% gross margin." },
            ]),
          ),
        ]),
      ),
    })
  expect(standing(optional, [notApplicable("sonnet"), verdict("codex")])).toHaveLength(4)
  expect(standing(optional, [notApplicable("sonnet"), notApplicable("codex")])).toEqual([])
})

it("rejects repeated evidence for a visual rule and permits the same observation about invariant wording", () => {
  const visual: Sheet = {
    ...sheet,
    rules: sheet.rules.map((rule) =>
      rule.id === "kpi-unit" ? { ...rule, rule: "Does the figure's colour contrast with the background?" } : rule,
    ),
  }
  const filed = (["sonnet", "codex"] as const).map((judge) =>
    verdict(judge, [], {
      answers: Object.fromEntries(
        sheet.styles.map((style) => [
          style,
          Object.fromEntries(sheet.rules.map(({ id }) => [id, { answer: "yes", evidence: "The total reads 5%." }])),
        ]),
      ),
    }),
  )
  const problems = standing(visual, filed)
  expect(problems).toHaveLength(4)
  expect(problems.every((problem) => problem.includes("kpi-unit: repeated-evidence"))).toBe(true)
})

it("excludes superseded answers from coverage and refuses a verdict missing its image binding", () => {
  const legacy = verdict("codex", [], { images: {} })
  const { definition, checklist, images, date, answers } = legacy.verdict
  const history = [{ definition, checklist, images: images ?? {}, date, answers }]
  const filed = [verdict("sonnet"), { ...legacy, verdict: { ...legacy.verdict, history } }]
  const pair = auditSheet(sheet, filed).pairs[0]!
  expect(pair.counts).toEqual({ yes: 2, no: 0, "n/a": 0 })
  expect(pair.currentCounts).toEqual({ yes: 1, no: 0, "n/a": 0 })
  expect(pair.reasons).toEqual(["missing-image-hash", "no-agreement"])
})

it.each([
  [
    "n/a without when",
    { variants: ["other"] },
    "n/a",
    "Only 2027–2029 amount cells appear in a single flat table.",
    "applicable-na",
  ],
  ["generic n/a", { when: "grouped rows" }, "n/a", "Not applicable here.", "absence-evidence-required"],
  [
    "absence-only yes",
    { when: "grouped rows" },
    "yes",
    "Store fit-out and Software licences form one flat list with no groups, so no subtotal is needed.",
    "absence-evidence",
  ],
  [
    "image-specific n/a",
    { when: "grouped rows" },
    "n/a",
    "Store fit-out and Software licences form one flat list with no groups, ending at the bold Total.",
    undefined,
  ],
  [
    "n/a naming the condition and the values it read",
    { when: "negative values" },
    "n/a",
    "No negative values: all labels positive (535 to 622).",
    undefined,
  ],
  [
    "n/a with a detail but no condition",
    { when: "negative values" },
    "n/a",
    "All labels positive (535 to 622).",
    "absence-evidence-required",
  ],
  ["bare denial n/a", { when: "stacked bars" }, "n/a", "No stacked bars.", "absence-evidence-required"],
  [
    "denial with only a restatement",
    { when: "stacked bars" },
    "n/a",
    "Bars are not stacked; each is one value.",
    "absence-evidence-required",
  ],
  [
    "denial and what the image shows",
    { when: "stacked bars" },
    "n/a",
    "No stacked bars: two grouped navy/sky bars per state.",
    undefined,
  ],
] as const)("%s under the condition on the current card", (_, fields, answer, evidence, reason) => {
  const current: Sheet = { ...sheet, rules: [{ ...sheet.rules[0]!, ...fields }] }
  const filed = [verdict("sonnet"), verdict("codex")].map((entry) => ({
    ...entry,
    verdict: {
      ...entry.verdict,
      answers: Object.fromEntries(current.styles.map((style) => [style, { "kpi-unit": { answer, evidence } }])),
    },
  }))
  const pairs = auditSheet(current, filed).pairs
  if (reason === undefined) expect(standing(current, filed)).toEqual([])
  else expect(pairs.every((pair) => pair.reasons.includes(reason))).toBe(true)
})

describe("a split settled by a third judge", () => {
  const split = [verdict("sonnet", ["neutral/kpi-unit", "midnight/kpi-unit"]), verdict("hunyuan")]
  const third = (answer: "yes" | "no" = "yes"): Filed => {
    const base = verdict("opus")
    return {
      ...base,
      verdict: {
        ...base.verdict,
        answers: Object.fromEntries(
          sheet.styles.map((style) => [
            style,
            { "kpi-unit": { answer, evidence: `${style}: 41% carries its % sign` } },
          ]),
        ),
        decisions: {
          "kpi-unit": {
            decidedBy: "majority",
            judges: ["claude-sonnet", "hy4-flash", "claude-opus"],
            reason: "The unit sits beside every figure.",
          },
        },
      },
    }
  }

  it("passes a minority no once a third judge's recorded answer makes the majority", () => {
    expect(standing(sheet, [...split, third()])).toEqual([])
  })

  it("fails the minority no without a third judge", () => {
    expect(standing(sheet, split)).toEqual([
      "kpi-unit in neutral is split (claude-sonnet: kpi-unit broken in neutral). Add a verdict from a third judge.",
      "kpi-unit in midnight is split (claude-sonnet: kpi-unit broken in midnight). Add a verdict from a third judge.",
    ])
  })

  it("does not count a deciding verdict as a judge of the whole sheet", () => {
    expect(standing(sheet, [verdict("sonnet"), third()])).toContain(
      "kpi needs current verdicts from judges of two vendors; it has claude-sonnet.",
    )
  })

  it("settles a yes against n/a by a Hy4 majority across two vendors", () => {
    const conditional: Sheet = {
      ...sheet,
      rules: sheet.rules.map((rule) => ({ ...rule, when: "units on the figures" })),
    }
    const answering = (
      judge: keyof typeof judges,
      given: "yes" | "n/a",
      evidence: (style: string) => string,
      decides = false,
    ): Filed => {
      const base = verdict(judge)
      return {
        ...base,
        verdict: {
          ...base.verdict,
          answers: Object.fromEntries(
            sheet.styles.map((style) => [style, { "kpi-unit": { answer: given, evidence: evidence(style) } }]),
          ),
          ...(decides
            ? {
                decisions: {
                  "kpi-unit": {
                    decidedBy: "majority",
                    judges: ["claude-sonnet", "gpt-6.2-sol", "hy4-flash"],
                    reason: "Two vendors see the unit.",
                  },
                },
              }
            : {}),
        },
      } as Filed
    }
    const filed = [
      answering(
        "sonnet",
        "n/a",
        (style) => `No units on the figures: ${style} shows the bare 41 beside Nordics gross margin.`,
      ),
      answering("codex", "yes", (style) => `${style}: the 41% figure carries its % sign.`),
    ]
    const split = auditSheet(conditional, filed).pairs.filter(({ rule }) => rule === "kpi-unit")
    expect(split.every(({ agrees }) => !agrees)).toBe(true)
    const decided = auditSheet(conditional, [
      ...filed,
      answering("hunyuan", "yes", (style) => `${style}: a % sign follows 41.`, true),
    ]).pairs
    expect(
      decided.filter(({ rule }) => rule === "kpi-unit").every(({ agrees, reasons }) => agrees && reasons.length === 0),
    ).toBe(true)
  })

  it("refuses a decision where the other judges agree", () => {
    expect(standing(sheet, [verdict("sonnet"), verdict("hunyuan"), third("no")])).toEqual([
      "claude-opus in neutral for kpi-unit: decision-without-split.",
      "claude-opus in midnight for kpi-unit: decision-without-split.",
    ])
  })
})

const all = sheet.styles.flatMap((style) => sheet.rules.map(({ id }) => `${style}/${id}`))
const covering = (
  judge: keyof typeof judges,
  pairs: readonly string[],
  answer = "yes",
  evidence = "41% sits above Nordics gross margin",
): Filed => {
  const full = verdict(judge)
  return {
    ...full,
    verdict: {
      ...full.verdict,
      answers: Object.fromEntries(
        sheet.styles.map((style) => [
          style,
          Object.fromEntries(
            sheet.rules
              .filter(({ id }) => pairs.includes(`${style}/${id}`))
              .map(({ id }) => [id, { answer, evidence: `${style}: ${evidence}` }]),
          ),
        ]),
      ),
    },
  } as Filed
}

describe("verdicts counted per pair", () => {
  it("passes partial files that together give every pair two vendors", () => {
    const geminiPairs = ["neutral/kpi-unit", "midnight/label-horizontal"]
    const codexPairs = all.filter((pair) => !geminiPairs.includes(pair))
    expect(
      standing(sheet, [verdict("sonnet"), covering("gemini", geminiPairs), covering("codex", codexPairs)]),
    ).toEqual([])
  })

  it("fails the pairs that a partial file leaves with one vendor", () => {
    expect(standing(sheet, [verdict("sonnet"), covering("gemini", ["neutral/kpi-unit"])])).toEqual([
      "kpi-unit in midnight needs valid answers from two vendors; it has claude-sonnet.",
      "label-horizontal in neutral needs valid answers from two vendors; it has claude-sonnet.",
      "label-horizontal in midnight needs valid answers from two vendors; it has claude-sonnet.",
    ])
  })
})

describe("an invalid older answer on a pair two vendors settle", () => {
  const leftover = covering("codex", ["neutral/kpi-unit"], "n/a", "The figure carries no unit to check.")

  it("moves to history with the retirement logged, so the pair passes", () => {
    const filed = [verdict("sonnet"), verdict("gemini"), leftover]
    expect(standing(sheet, filed)).toEqual(["gpt-6.2-sol in neutral for kpi-unit: applicable-na."])
    const { filed: retired, log } = retireSettled(sheet, filed, "2026-12-03")
    expect(log).toEqual([
      {
        file: "kpi/codex.json",
        judge: "gpt-6.2-sol",
        style: "neutral",
        rule: "kpi-unit",
        reasons: ["applicable-na"],
        settledBy: ["claude-sonnet", "gemini-4-hydrogen-high"],
      },
    ])
    const codex = retired.find(({ file }) => file === "kpi/codex.json")!.verdict
    expect(codex.answers.neutral).toEqual({})
    expect(codex.history?.at(-1)).toMatchObject({
      date: "2026-12-03",
      answers: { neutral: { "kpi-unit": leftover.verdict.answers.neutral!["kpi-unit"] } },
      retired: [
        {
          style: "neutral",
          rule: "kpi-unit",
          reasons: ["applicable-na"],
          settledBy: ["claude-sonnet", "gemini-4-hydrogen-high"],
        },
      ],
    })
    expect(standing(sheet, retired)).toEqual([])
  })

  it("stays and keeps flagging while the pair is unsettled", () => {
    const filed = [
      verdict("sonnet"),
      leftover,
      covering(
        "gemini",
        all.filter((pair) => pair !== "neutral/kpi-unit"),
      ),
    ]
    const { filed: kept, log } = retireSettled(sheet, filed, "2026-12-03")
    expect(log).toEqual([])
    expect(kept).toEqual(filed)
    expect(standing(sheet, kept)).toContain("gpt-6.2-sol in neutral for kpi-unit: applicable-na.")
  })
})

describe("the unordered list rule on keyed markers", () => {
  const answering = (target: Sheet, answer: "n/a" | "yes", evidence: string) =>
    (["sonnet", "codex"] as const).map((judge) => {
      const base = verdict(judge)
      return {
        ...base,
        verdict: {
          ...base.verdict,
          block: target.block,
          variant: target.variant,
          definition: target.definition,
          checklist: target.checklist,
          answers: Object.fromEntries(
            target.styles.map((style) => [
              style,
              { "list-item-unordered": { answer, evidence: `${style}: ${evidence}` } },
            ]),
          ),
          images: Object.fromEntries(target.styles.map((style) => [style, images.neutral])),
        },
      } as Filed
    })
  const unordered = (target: Sheet) =>
    auditSheet(
      target,
      answering(
        target,
        "n/a",
        "The letters A to D key each answer choice, so the options are keyed, not an unordered list.",
      ),
    ).pairs.filter(({ rule }) => rule === "list-item-unordered")

  it("accepts n/a with evidence that the markers key the items", () => {
    const quiz = sheetOf("quiz-question")
    expect(quiz.rules.find(({ id }) => id === "list-item-unordered")?.when).toBe("unordered")
    expect(unordered(quiz).every(({ agrees, reasons }) => agrees && reasons.length === 0)).toBe(true)
  })

  it("still requires an answer from a bulleted list", () => {
    const bullet = sheetOf("list", undefined, undefined, "bullet")
    expect(unordered(bullet).every(({ reasons }) => reasons.includes("applicable-na"))).toBe(true)
  })
})

describe("settling a pair by distinct vendors, whichever they are", () => {
  it("settles with Anthropic and Tencent answering yes", () => {
    expect(standing(sheet, [verdict("sonnet"), verdict("hunyuan")])).toEqual([])
  })

  it("does not settle with two Anthropic judges", () => {
    const pairs = auditSheet(sheet, [verdict("sonnet"), verdict("opus")]).pairs
    expect(pairs.every(({ agrees }) => !agrees)).toBe(true)
  })

  it("settles a 2-1 across three vendors by majority", () => {
    const pairs = auditSheet(sheet, [
      verdict("sonnet", ["neutral/kpi-unit"]),
      verdict("hunyuan"),
      verdict("codex"),
    ]).pairs
    expect(pairs.find(({ style, rule }) => style === "neutral" && rule === "kpi-unit")?.agrees).toBe(true)
  })
})
