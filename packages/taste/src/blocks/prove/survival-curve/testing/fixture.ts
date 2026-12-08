import type { Fixture } from "../../../../testing/fixture.js"

export const survivalCurve = {
  parts: [
    "header",
    "axis",
    "time-axis",
    "tick",
    "line",
    "legend",
    "row",
    "value-label",
    "threshold-label",
    "source-line",
  ],
  deviations: {
    legend: "Labels at the curve ends name the treatments. The legend is the fallback.",
    "threshold-label": "The chart uses regular probability ticks and identifies censor marks in its own key.",
    "value-label": "The probability scale gives the step levels and the risk table prints the counts.",
  },
} satisfies Fixture
