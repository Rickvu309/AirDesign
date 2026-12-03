import { describe, expect, it } from "vitest"

import type { Sheet } from "./cards.js"
import { judges, sheet, verdict } from "./verdict-fixtures.js"
import { auditSheet, type Filed, retireSettled, standing } from "./verdicts.js"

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

describe("settling n/a against no by the same majority as yes", () => {
  const conditional: Sheet = {
    ...sheet,
    rules: sheet.rules.map((rule) => ({ ...rule, when: "units on the figures" })),
  }
  const notApplicable = (judge: keyof typeof judges): Filed => {
    const base = verdict(judge)
    return {
      ...base,
      verdict: {
        ...base.verdict,
        answers: Object.fromEntries(
          sheet.styles.map((style) => [
            style,
            {
              "kpi-unit": {
                answer: "n/a",
                evidence: `No units on the figures: ${style} shows a bare 41 beside Nordics gross margin.`,
              },
            },
          ]),
        ),
      },
    }
  }
  const broken = (judge: keyof typeof judges) => verdict(judge, ["neutral/kpi-unit", "midnight/kpi-unit"])
  const settles = (filed: readonly Filed[]) =>
    auditSheet(conditional, filed)
      .pairs.filter(({ rule }) => rule === "kpi-unit")
      .map(({ agrees }) => agrees)

  it("settles n/a from three vendors against one no", () => {
    expect(
      settles([notApplicable("sonnet"), notApplicable("codex"), notApplicable("gemini"), broken("hunyuan")]),
    ).toEqual([true, true])
  })

  it("does not settle n/a from one vendor against one no", () => {
    expect(settles([notApplicable("sonnet"), broken("hunyuan")])).toEqual([false, false])
  })

  it("does not settle n/a tied with no", () => {
    expect(settles([notApplicable("sonnet"), notApplicable("gemini"), broken("codex"), broken("hunyuan")])).toEqual([
      false,
      false,
    ])
  })
})

describe("a pair that only Anthropic models settle", () => {
  const kpiUnit = (filed: readonly Filed[]) => auditSheet(sheet, filed).pairs.filter(({ rule }) => rule === "kpi-unit")

  it("is provisional when Sonnet and Opus agree", () => {
    expect(
      kpiUnit([verdict("sonnet"), verdict("opus")]).every(({ agrees, provisional }) => !agrees && provisional),
    ).toBe(true)
    expect(standing(sheet, [verdict("sonnet"), verdict("opus")])).toContain(
      "kpi needs current verdicts from judges of two vendors; it has claude-sonnet, claude-opus.",
    )
  })

  it("is nothing when another vendor validly disagrees", () => {
    const conditional: Sheet = {
      ...sheet,
      rules: sheet.rules.map((rule) => ({ ...rule, when: "units on the figures" })),
    }
    const base = verdict("gemini")
    const disagreeing = {
      ...base,
      verdict: {
        ...base.verdict,
        answers: Object.fromEntries(
          sheet.styles.map((style) => [
            style,
            {
              "kpi-unit": {
                answer: "n/a",
                evidence: `No units on the figures: ${style} shows a bare 41 beside Nordics gross margin.`,
              },
            },
          ]),
        ),
      },
    } as Filed
    const pairs = auditSheet(conditional, [verdict("sonnet"), verdict("opus"), disagreeing]).pairs.filter(
      ({ rule }) => rule === "kpi-unit",
    )
    expect(pairs.every(({ agrees, provisional }) => !agrees && !provisional)).toBe(true)
  })

  it("is nothing when the same model answers twice", () => {
    const again = { ...verdict("sonnet"), file: "kpi/sonnet-again.json" }
    expect(kpiUnit([verdict("sonnet"), again]).every(({ agrees, provisional }) => !agrees && !provisional)).toBe(true)
  })

  it.each(["codex", "hunyuan", "gemini"] as const)("is fully settled when Opus agrees with %s", (other) => {
    expect(kpiUnit([verdict("opus"), verdict(other)]).every(({ agrees, provisional }) => agrees && !provisional)).toBe(
      true,
    )
  })
})

describe("a judge's whole file retired by the recorder", () => {
  const retiredFile = (judge: keyof typeof judges): Filed => {
    const full = verdict(judge)
    return {
      ...full,
      verdict: { ...full.verdict, images: {}, answers: {}, history: [{ ...full.verdict, retired: [] }] },
    }
  }

  it("counts no answer from that judge and is not stale", () => {
    const { current, stale, pairs } = auditSheet(sheet, [retiredFile("sonnet")])
    expect(current).toHaveLength(1)
    expect(stale).toEqual([])
    expect(pairs.map(({ counts }) => counts)).toEqual(pairs.map(() => ({ yes: 0, no: 0, "n/a": 0 })))
  })

  it("leaves the pairs to the two vendors still answering", () => {
    expect(standing(sheet, [retiredFile("sonnet"), verdict("codex"), verdict("gemini")])).toEqual([])
    expect(standing(sheet, [retiredFile("sonnet"), verdict("codex")])).toContain(
      "kpi-unit in neutral needs valid answers from two vendors; it has gpt-6.2-sol.",
    )
  })
})
