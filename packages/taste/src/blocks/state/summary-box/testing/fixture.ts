import type { Fixture } from "../../../../testing/fixture.js"

export const summaryBox = {
  parts: ["titled-box", "list-item", "big-number"],
  deviations: {
    "big-number": "One title and short points synthesize the finding.",
  },
} satisfies Fixture
