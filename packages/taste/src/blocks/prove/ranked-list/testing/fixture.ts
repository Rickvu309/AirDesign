import type { Fixture } from "../../../../testing/fixture.js"

export const rankedList = {
  sample: { source: "AirDesign worked example: European store sales by city, FY26 (simulated)" },
  parts: ["header", "row", "label", "value-label", "bar", "marker-number", "source-line"],
  deviations: {
    row: "The ranked bars align names and exact values without table rules.",
  },
} satisfies Fixture
