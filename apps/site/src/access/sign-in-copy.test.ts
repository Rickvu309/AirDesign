import { describe, expect, it } from "vitest"
import { signInCopy } from "./sign-in-copy"

describe("signInCopy", () => {
  it("shows an example address for a refusal and a retry for a send failure", () => {
    expect(signInCopy.emailRefused).toMatch(/email like \S+@\S+/i)
    expect(signInCopy.emailFailed).toMatch(/not sent.*try again/i)
  })

  it("tells a person what to do next in every refusal", () => {
    for (const line of [
      signInCopy.emailRefused,
      signInCopy.emailFailed,
      signInCopy.emailBusy,
      signInCopy.codeRefused,
    ]) {
      expect(line).toMatch(/\b(use|try|enter)\b/i)
      expect(line).not.toMatch(/oops|sorry|invalid|your fault/i)
    }
  })
})
