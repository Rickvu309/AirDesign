import type { Fixture } from "../../../../testing/fixture.js"

export const findingsAndImplications = {
  parts: ["row", "marker-number", "label", "arrow"],
  deviations: {
    "marker-number": "Aligned rows and arrows show which implication belongs to each finding.",
  },
} satisfies Fixture
