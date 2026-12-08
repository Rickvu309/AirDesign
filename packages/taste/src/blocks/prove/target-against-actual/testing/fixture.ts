import type { Fixture } from "../../../../testing/fixture.js"

export const targetAgainstActual = {
  parts: [
    "header",
    "axis",
    "gridline",
    "label",
    "value-label",
    "source-line",
    "bar",
    "reference-line",
    "threshold-label",
  ],
  deviations: {
    gridline: "The common zero, exact actuals and target marks give the reading guides.",
  },
} satisfies Fixture
