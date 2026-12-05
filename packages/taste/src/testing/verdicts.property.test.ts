import fc from "fast-check"
import { expect, it } from "vitest"

import { askedChecklist, type Sheet } from "./cards.js"
import { judges, sheet, verdict } from "./verdict-fixtures.js"
import { auditSheet, type Filed } from "./verdicts.js"

type Given = "yes" | "no" | "n/a"
type Judge = keyof typeof judges

const conditional: Sheet = {
  ...sheet,
  rules: sheet.rules.map((rule) => ({ ...rule, when: "units on the figures" })),
}
const evidence = {
  yes: (style: string) => `${style}: the 41% figure carries its % sign.`,
  no: (style: string) => `${style}: the 41 figure has no % sign.`,
  "n/a": (style: string) => `No units on the figures: ${style} shows the bare 41 beside Nordics gross margin.`,
}
const answering = (judge: Judge, given: Given, change: Partial<Filed["verdict"]> = {}): Filed => {
  const base = verdict(judge)
  return {
    ...base,
    verdict: {
      ...base.verdict,
      answers: Object.fromEntries(
        conditional.styles.map((style) => [style, { "kpi-unit": { answer: given, evidence: evidence[given](style) } }]),
      ),
      ...change,
    },
  }
}
const kpiPairs = (filed: readonly Filed[]) =>
  auditSheet(conditional, filed).pairs.filter(({ rule }) => rule === "kpi-unit")

const pool = Object.keys(judges) as Judge[]
const choices: readonly (Given | undefined)[] = [undefined, "yes", "no", "n/a"]
const panels = pool.reduce<(readonly [Judge, Given][])[]>(
  (panels, judge) =>
    panels.flatMap((panel) =>
      choices.map((given) => (given === undefined ? panel : [...panel, [judge, given] as const])),
    ),
  [[]],
)

it("settles a pair yes or n/a only by a two-vendor majority over no, for every panel of up to five judges", () => {
  for (const panel of panels) {
    const said = (given: Given) => panel.filter(([, answer]) => answer === given).map(([judge]) => judges[judge])
    const settles = (given: Given) =>
      new Set(said(given).map(({ vendor }) => vendor)).size >= 2 && said(given).length > said("no").length
    const unanimous = (given: Given) =>
      panel.length > 0 &&
      said(given).length === panel.length &&
      said(given).every(({ vendor }) => vendor === "anthropic") &&
      new Set(said(given).map(({ model }) => model)).size >= 2
    for (const pair of kpiPairs(panel.map(([judge, given]) => answering(judge, given)))) {
      const where = `${JSON.stringify(panel)} in ${pair.style}`
      expect(pair.valid.length, where).toBe(panel.length)
      expect(pair.agrees, where).toBe(settles("yes") || settles("n/a"))
      expect(pair.provisional, where).toBe(!pair.agrees && (unanimous("yes") || unanimous("n/a")))
    }
  }
  expect(panels.length).toBe(4 ** pool.length)
})

const binding = fc.constantFrom("definition", "checklist", "image", undefined)

it("counts a verdict only on the drawing, checklist and images it was judged on", () => {
  fc.assert(
    fc.property(
      fc.uniqueArray(fc.constantFrom(...pool), { minLength: 1, maxLength: pool.length }),
      fc.array(fc.constantFrom<Given>("yes", "no", "n/a"), { minLength: pool.length, maxLength: pool.length }),
      fc.array(binding, { minLength: pool.length, maxLength: pool.length }),
      (panel, given, broken) => {
        const filed = panel.map((judge, at) => {
          const change: Partial<Filed["verdict"]> =
            broken[at] === "definition"
              ? { definition: "sha256:another-drawing" }
              : broken[at] === "checklist"
                ? { checklist: "sha256:other-rules" }
                : broken[at] === "image"
                  ? { images: { neutral: "", midnight: "" } }
                  : {}
          return answering(judge, given[at]!, change)
        })
        const kept = panel.filter((_, at) => broken[at] === undefined).map((judge) => judges[judge].model)
        for (const pair of kpiPairs(filed))
          expect(pair.valid.map(({ verdict }) => verdict.judge.model).toSorted()).toEqual(kept.toSorted())
      },
    ),
    { numRuns: 200 },
  )
})

const asked = ["id", "card", "rule"] as const
const unasked = ["when", "exceptVariants", "variants", "scope"] as const

it("changes the checklist digest exactly when a rule it asks changes", () => {
  fc.assert(
    fc.property(
      fc.integer({ min: 0, max: sheet.rules.length - 1 }),
      fc.constantFrom(...asked, ...unasked),
      fc.string({ minLength: 1, maxLength: 12 }),
      (at, field, value) => {
        const rules = sheet.rules.map((rule, index) => (index === at ? { ...rule, [field]: value } : rule))
        const before = sheet.rules[at] as Record<string, unknown>
        const moved = (asked as readonly string[]).includes(field) && before[field] !== value
        expect(askedChecklist(rules) !== askedChecklist(sheet.rules)).toBe(moved)
      },
    ),
    { numRuns: 200 },
  )
})
