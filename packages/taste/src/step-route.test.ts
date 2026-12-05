import { describe, expect, it } from "vitest"

import { block } from "./blocks/index.js"
import { formats, styles } from "./index.js"

const deck = { theme: styles[0]!.theme, size: formats[0]!.size }

describe("steps over a system view", () => {
  it("points a dynamic view without steps to the other diagram types", () => {
    expect(() => block("dynamic-view", { steps: [] }, deck)).toThrow(/sequence-diagram.*request-path/)
  })

  it("points a dynamic view with a timed step to request-path", () => {
    const steps = [{ from: "Customer", to: "Banking web", does: "Starts sign-in", latencyMs: 4 }]
    expect(() => block("dynamic-view", { steps }, deck)).toThrow(/request-path/)
  })

  it("refuses a step that skips a relationship in the static view", () => {
    const steps = [{ from: "Customer", to: "Amazon Cognito", does: "Signs in" }]
    expect(() => block("dynamic-view", { steps }, deck)).toThrow(/no link.*sequence-diagram.*request-path/)
  })

  it("points a plain message exchange to sequence-diagram", () => {
    const steps = [{ from: "Cognito", to: "Web shop", does: "Returns credentials" }]
    expect(() => block("auth-flow", { steps }, deck)).toThrow(/no token kind on the steps.*sequence-diagram/)
  })
})

const assertion = {
  title: "The portal checks the assertion before opening",
  scenario: "SAML sign-in",
  parts: [
    { name: "Identity provider", layer: "Issuer", type: "Issuer", technology: "SAML", does: "Signs assertion" },
    { name: "Portal", layer: "Service", type: "Recipient", technology: "ACS", does: "Checks assertion" },
  ],
  zones: [
    { name: "Issuer", icon: "" },
    { name: "Service", icon: "" },
  ],
  links: [{ from: "Identity provider", to: "Portal", over: "HTTPS" }],
  tokens: [
    { type: "saml-assertion", issuer: "Identity provider", audience: "Portal", verification: "Issuer certificate" },
  ],
  steps: [
    {
      from: "Identity provider",
      to: "Portal",
      action: "issue",
      token: "saml-assertion",
      does: "Sign assertion",
    },
    {
      from: "Identity provider",
      to: "Portal",
      action: "present",
      token: "saml-assertion",
      does: "Send to the assertion consumer endpoint",
    },
    {
      from: "Portal",
      to: "Portal",
      action: "validate",
      token: "saml-assertion",
      does: "Verify signature and reject invalid assertions",
    },
  ],
}

describe("auth-flow token lifecycle", () => {
  it("places a direct assertion exchange with its own recipient validation step", () => {
    expect(block("auth-flow", assertion, deck)).toBeDefined()
  })

  it("refuses a validation step outside the intended recipient", () => {
    const steps = assertion.steps.map((step) =>
      step.action === "validate" ? { ...step, from: "Identity provider", to: "Identity provider" } : step,
    )
    expect(() => block("auth-flow", { ...assertion, steps }, deck)).toThrow(/must validate at the intended recipient/)
  })

  it("refuses a refresh token sent to the resource server", () => {
    const steps = [
      { from: "Cognito", to: "Web shop", action: "issue", token: "refresh-token", does: "Issue refresh token" },
      { from: "Web shop", to: "Orders API", action: "refresh", token: "refresh-token", does: "Refresh access token" },
    ]
    expect(() => block("auth-flow", { steps }, deck)).toThrow(/send the refresh token only to its issuer/)
  })
})
