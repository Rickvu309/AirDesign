import type { Fixture } from "../../../../testing/fixture.js"

export const boxPlot = {
  sample: { source: "AirDesign, Dayton weld cycle-time summaries, April–June 2025 (illustrative)" },
  parts: ["header", "axis", "gridline", "label", "value-label", "source-line", "range-bar", "whisker", "point"],
  deviations: {
    "value-label": "The reader compares quartiles, medians and outliers on the shared scale.",
  },
} satisfies Fixture
