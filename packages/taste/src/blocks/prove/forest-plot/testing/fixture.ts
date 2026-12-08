import type { Fixture } from "../../../../testing/fixture.js"

export const forestPlot = {
  sample: {
    source: "AirDesign worked example: Northlake relapse hazard ratios and pooled analysis (simulated)",
  },
  parts: ["header", "row", "label", "point", "whisker", "reference-line", "value-label", "axis", "source-line"],
  deviations: {
    row: "The study name and its estimate share a baseline without a table rule.",
  },
} satisfies Fixture
