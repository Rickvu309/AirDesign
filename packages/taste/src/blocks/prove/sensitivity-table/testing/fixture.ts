import type { Fixture } from "../../../../testing/fixture.js"

export const sensitivityTable = {
  parts: ["header-row", "row", "cell", "value-label", "heat-cell", "highlight", "label"],
  deviations: {
    "heat-cell": "Exact results support comparison and a highlight identifies the base case.",
  },
} satisfies Fixture
