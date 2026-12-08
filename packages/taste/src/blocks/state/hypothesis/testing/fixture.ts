import type { Fixture } from "../../../../testing/fixture.js"

export const hypothesis = {
  parts: ["titled-box", "label", "tag", "status-mark"],
  deviations: {
    "titled-box": "Shared columns align each claim with its test and status.",
  },
} satisfies Fixture
