import type { Fixture } from "../../../../testing/fixture.js"

export const errorBarChart = {
  sample: { source: "AirDesign, Ohio plant training cohort score summaries, 2025 (illustrative)" },
  parts: ["header", "axis", "gridline", "bar", "whisker", "label", "value-label", "source-line"],
  deviations: {
    bar: "Points show the estimates and whiskers show their uncertainty.",
    "value-label": "The scale and whiskers give estimates and intervals. Sample sizes appear separately.",
  },
} satisfies Fixture
