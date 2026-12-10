import { expect, it } from "vitest"
import { legalSentences, type LegalValues } from "./legal-facts"

const empty: LegalValues = {
  legalName: "",
  address: "",
  legalEmail: "",
  privacyEmail: "",
  governingLaw: "",
  courts: "",
  liabilityCap: "",
  effectiveDate: "",
  backupWindow: "",
  exportWindow: "",
  logWindow: "",
  transferTool: "",
}

const filled = Object.fromEntries(Object.keys(empty).map((key) => [key, `Value of ${key}`])) as LegalValues

it("says a value is being settled, with no bracket, while it is empty", () => {
  const sentences = Object.values(legalSentences(empty))
  for (const sentence of sentences) {
    expect(sentence).not.toMatch(/[[\]]/)
    expect(sentence).toMatch(/being settled\.$/)
  }
})

it("takes each value the moment the config has it", () => {
  const sentences = legalSentences(filled)
  for (const [key, sentence] of Object.entries(sentences)) {
    expect(sentence).toContain(`Value of ${key}`)
    expect(sentence).not.toContain("being settled")
  }
})
