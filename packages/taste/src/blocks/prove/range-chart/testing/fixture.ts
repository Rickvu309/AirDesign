import type { Fixture } from "../../../../testing/fixture.js"

export const rangeChart = {
  sample: { source: "AirDesign, Brightline Software valuation analysis, 28 November 2026 (illustrative)" },
  parts: ["header", "axis", "gridline", "label", "value-label", "source-line", "range-bar", "reference-line", "legend"],
  deviations: {
    gridline: "The tick labels, benchmark line and exact endpoints give the reader the scale.",
    legend: "Each interval names its method and basis directly.",
  },
} satisfies Fixture
