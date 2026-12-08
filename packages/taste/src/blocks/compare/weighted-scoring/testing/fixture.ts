import type { Fixture } from "../../../../testing/fixture.js"

export const weightedScoring = {
  parts: ["header-row", "row", "cell", "label", "value-label", "bar", "highlight"],
  deviations: {
    bar: "Right-aligned scores and totals give exact comparisons on the declared scale.",
  },
} satisfies Fixture
