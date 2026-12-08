import type { Fixture } from "../fixture.js"

export const waterfall = {
  parts: ["header", "axis", "gridline", "label", "value-label", "source-line", "bar", "step-line", "reference-line"],
  deviations: {
    gridline: "The step lines connect each bar to the next and show the running total.",
  },
} satisfies Fixture
