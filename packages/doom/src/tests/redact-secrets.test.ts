import { describe, expect, it } from "vitest"

import { leaks, plainText, secretsOf } from "../redact/redact-secrets.js"
import { testVocabulary } from "../testing/placeholder-vocabulary.js"

describe("checking an offered placeholder", () => {
  const secrets = secretsOf(["Acme sold IBM gear for 18.4M"], [], new Set(testVocabulary.common))

  it("treats every uncommon word of three or more letters as secret, whatever its case", () => {
    expect(leaks("Ibm gear", secrets)).toBe(true)
    expect(leaks("acme", secrets)).toBe(true)
  })

  it("sees through look-alike letters, hidden characters and wide digits", () => {
    expect(leaks("\u0410cme", secrets)).toBe(true)
    expect(leaks("Ac\u200bme", secrets)).toBe(true)
    expect(leaks("１８.４M", secrets)).toBe(true)
    expect(plainText("Ａ\u200dсmе")).toBe("Acme")
  })
})

describe("checking an offered placeholder, round two", () => {
  const secrets = secretsOf(["AcmeCorp grew ٣٩٠٦ units"], [], new Set(testVocabulary.common))

  it("splits joined words into their parts", () => {
    expect(leaks("Acme", secrets)).toBe(true)
    expect(leaks("corp", secrets)).toBe(true)
  })

  it("compares digits of every script as plain digits", () => {
    expect(leaks("3906", secrets)).toBe(true)
    expect(leaks("٣٩٠٦", secretsOf(["3906 units"], [], new Set(testVocabulary.common)))).toBe(true)
  })
})
