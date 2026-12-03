import { describe, expect, it } from "vitest"

import { templatedEvidence } from "./verdict-evidence.js"

const answer = (evidence: string, given = "yes") => ({ answer: given, evidence })
const questions: Record<string, string> = {
  "cell-contrast": "Does essential text meet WCAG AA against its immediate background?",
  "cell-precision": "Do comparable numbers in a column use the same precision?",
  "bar-focus": "If colour singles out one or more bars, does each accent identify a category?",
  "column-focus": "If one column has its own colour, is it the column the title talks about?",
  "header-subject": "Can the reader identify the reporting unit, measure and period?",
  "kpi-unit": "Does each figure show its unit?",
  "kpi-pairing": "Is each label directly below its own number?",
}
const ruleOf = (_image: string, id: string) => ({ id, rule: questions[id] ?? "" })

describe("templated evidence in one answer file", () => {
  it("finds the same sentence across images once style names, colours and the image's own name are removed", () => {
    expect(
      templatedEvidence(
        {
          "budget-table-clinical.png": {
            "cell-contrast": answer("Dark navy digits on the white clinical budget table read clearly."),
          },
          "budget-table-midnight.png": {
            "cell-contrast": answer("Pale grey digits on the dark midnight budget table read clearly."),
          },
          "budget-table-editorial.png": {
            "cell-precision": answer("Every amount shows whole thousands, 1,240 to 3,900."),
          },
        },
        ruleOf,
      ),
    ).toEqual([
      { image: "budget-table-clinical.png", rule: "cell-contrast" },
      { image: "budget-table-midnight.png", rule: "cell-contrast" },
    ])
  })

  it("keeps observations that differ in what they saw", () => {
    expect(
      templatedEvidence(
        {
          "bar-clinical.png": { "bar-focus": answer("Germany's bar is the only blue one, the title's market.") },
          "bar-midnight.png": { "bar-focus": answer("Germany alone is accented; the other four bars stay grey.") },
          "column-neutral.png": {
            "column-focus": answer("Q4 is the only accented column, the quarter the title names."),
          },
        },
        ruleOf,
      ),
    ).toEqual([])
  })

  it("ignores the same evidence repeated for two rules on one image", () => {
    expect(
      templatedEvidence(
        {
          "kpi-neutral.png": {
            "kpi-unit": answer("41% gross margin, Nordics."),
            "kpi-pairing": answer("41% gross margin, Nordics."),
          },
        },
        ruleOf,
      ),
    ).toEqual([])
  })

  it("lets a content rule repeat the same quoted fact in every style", () => {
    expect(
      templatedEvidence(
        {
          "bar-clinical.png": {
            "header-subject": answer("The subtitle gives 'four US states', '1973' and 'arrests per 100,000'."),
          },
          "bar-midnight.png": {
            "header-subject": answer("The subtitle gives 'four US states', '1973' and 'arrests per 100,000'."),
          },
        },
        ruleOf,
      ),
    ).toEqual([])
  })

  it("refuses a repeated n/a even on a content rule", () => {
    expect(
      templatedEvidence(
        {
          "bar-clinical.png": {
            "header-subject": answer("No reporting unit: the slide shows only a question.", "n/a"),
          },
          "bar-midnight.png": {
            "header-subject": answer("No reporting unit: the slide shows only a question.", "n/a"),
          },
        },
        ruleOf,
      ),
    ).toHaveLength(2)
  })
})
