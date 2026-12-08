import type { Fixture } from "../../../../testing/fixture.js"

export const assumptions = {
  parts: ["row", "label", "tag", "value-label"],
  deviations: {
    "value-label": "The assumption cell can give a figure with its unit or state a condition in words.",
  },
} satisfies Fixture
