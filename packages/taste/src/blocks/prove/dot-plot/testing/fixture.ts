import type { Fixture } from "../../../../testing/fixture.js"

export const dotPlot = {
  parts: ["header", "axis", "gridline", "label", "value-label", "source-line", "point", "range-bar", "legend"],
  deviations: {
    gridline: "Exact values at the dots and the line or arrow between them explain each comparison.",
  },
} satisfies Fixture
