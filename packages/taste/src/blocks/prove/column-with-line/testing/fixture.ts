import type { Fixture } from "../../../../testing/fixture.js"

export const columnWithLine = {
  parts: [
    "header",
    "axis",
    "gridline",
    "label",
    "value-label",
    "source-line",
    "bar",
    "line",
    "point",
    "legend",
    "swatch",
  ],
  deviations: {
    gridline: "Each measure can have its own unit, so a common grid would imply a shared scale.",
    legend: "The two measures and their units are named directly at the series.",
    point: "Selected values label the line itself at their columns.",
    swatch: "Names beside the columns and line identify both measures.",
  },
} satisfies Fixture
