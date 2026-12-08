import type { Fixture } from "../../../../testing/fixture.js"

export const mekko = {
  parts: ["header", "axis", "gridline", "label", "value-label", "source-line", "segment", "legend", "axis-break"],
  deviations: {
    "axis-break": "The scales show each full normalized whole. An axis break would misstate the areas.",
    gridline: "Group boundaries and direct share labels show how each stacked rectangle is divided.",
    legend: "The components are named directly in the first column with room. The legend is the fallback.",
  },
} satisfies Fixture
