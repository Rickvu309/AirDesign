import type { Fixture } from "../../../../testing/fixture.js"

export const scatter = {
  sample: { source: "AirDesign, UK store footprint and sales productivity dataset, FY25 (illustrative)" },
  parts: [
    "header",
    "axis",
    "gridline",
    "label",
    "value-label",
    "source-line",
    "point",
    "reference-line",
    "leader-line",
    "legend",
  ],
  deviations: {
    gridline: "The two labelled scales and meaningful average lines give the reader position.",
    "leader-line": "Each selected point has its name directly beside it.",
    legend: "Accent highlights individually named points. The block has no colour-coded groups.",
  },
} satisfies Fixture
