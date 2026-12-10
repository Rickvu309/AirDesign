import { describe, expect, it } from "vitest"
import { emailBusyFor, signInCopy } from "./sign-in-copy"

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
      emailBusyFor(15),
      signInCopy.codeRefused,
    ]) {
      expect(line).toMatch(/\b(use|try|enter)\b/i)
      expect(line).not.toMatch(/oops|sorry|invalid|your fault/i)
    }
  })

  it("says how many minutes to wait when the sign-in mail is held back", () => {
    expect([emailBusyFor(15), emailBusyFor(1), emailBusyFor(undefined)]).toEqual([
      "Email not sent. Try again in 15 minutes.",
      "Email not sent. Try again in 1 minute.",
      "Email not sent. Try again in a few minutes.",
    ])
  })
})
