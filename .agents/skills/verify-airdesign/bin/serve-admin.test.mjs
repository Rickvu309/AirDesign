import { describe, expect, it } from "vitest"
import { adminEmails } from "./serve.mjs"

describe("the stack's admin list", () => {
  it("is off unless ADMIN_EMAILS names someone", () => {
    expect(adminEmails({})).toBeUndefined()
    expect(adminEmails({ ADMIN_EMAILS: " , " })).toBeUndefined()
  })

  it("passes the trimmed, lowercased emails with every outside source off", () => {
    expect(
      adminEmails({ ADMIN_EMAILS: " Ana@Example.com,bo@example.com ", INTERNAL_EMAILS: "bo@example.com" }),
    ).toEqual({
      settings: {
        emails: ["ana@example.com", "bo@example.com"],
        sentry: undefined,
        posthog: undefined,
        github: undefined,
        intercom: undefined,
        linear: undefined,
      },
      team: ["bo@example.com"],
    })
  })
})
