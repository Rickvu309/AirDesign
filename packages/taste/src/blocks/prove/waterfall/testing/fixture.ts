import type { Fixture } from "../../../../testing/fixture.js"

export const waterfall = {
  parts: [
    "header",
    "axis",
    "gridline",
    "label",
    "value-label",
    "source-line",
    "bar",
    "step-line",
    "reference-line",
    "axis-break",
  ],
  deviations: {
    gridline: "The step lines connect each bar to the next and show the running total.",
  },
} satisfies Fixture
