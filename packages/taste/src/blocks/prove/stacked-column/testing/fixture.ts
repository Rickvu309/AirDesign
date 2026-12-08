import type { Fixture } from "../../../../testing/fixture.js"

export const stackedColumn = {
  parts: [
    "header",
    "axis",
    "gridline",
    "label",
    "value-label",
    "source-line",
    "segment",
    "legend",
    "swatch",
    "bracket",
  ],
  deviations: {
    bracket: "Each varying total is printed above its own stack, where it identifies that column.",
    gridline: "The shared zero, named segments and labelled totals give the comparisons.",
    legend: "The stack names its parts beside the last column when they fit. The legend is the fallback for shares.",
    swatch: "Names beside the segments identify the parts directly in both amounts and percentages.",
  },
} satisfies Fixture
