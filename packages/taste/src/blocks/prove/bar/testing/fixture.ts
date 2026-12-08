import type { Fixture } from "../../../../testing/fixture.js"

export const bar = {
  parts: ["header", "axis", "gridline", "label", "value-label", "source-line", "bar", "reference-line", "legend"],
  deviations: {
    gridline: "The exact end values and common zero give the reader the scale.",
    legend:
      "Grouped bars name the series beside the first group with room, and stacked bars name them inside a stack or beside the first or last stack. The legend is the fallback.",
  },
} satisfies Fixture
