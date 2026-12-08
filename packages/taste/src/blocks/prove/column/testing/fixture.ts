import type { Fixture } from "../../../../testing/fixture.js"

export const column = {
  parts: [
    "header",
    "axis",
    "gridline",
    "label",
    "value-label",
    "source-line",
    "bar",
    "reference-line",
    "legend",
    "growth-arrow",
  ],
  deviations: {
    gridline: "The exact values and common zero give the reader the scale.",
    "growth-arrow": "The categories can be unordered and the block compares their values.",
    legend:
      "The first paired group names actual and reference marks directly when they fit. The legend is the fallback.",
  },
} satisfies Fixture
