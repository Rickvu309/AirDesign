import type { Fixture } from "../../../../testing/fixture.js"

export const caseCard = {
  parts: ["card", "logo", "header", "big-number", "label", "quote"],
  deviations: {
    logo: "The heading can name the client or describe a confidential client in words.",
    quote: "The case gives a measured result. Qualitative evidence goes in the customer quote block.",
  },
} satisfies Fixture
