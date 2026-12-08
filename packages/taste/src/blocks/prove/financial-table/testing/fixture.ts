import type { Fixture } from "../../../../testing/fixture.js"

export const financialTable = {
  sample: { source: "AirDesign worked example: Northwind Tools income statement (simulated)" },
  parts: ["header-row", "row", "cell", "label", "value-label", "rule", "bracket", "source-line"],
  deviations: {
    bracket: "Rules, type weight and indentation identify subtotals and their detail lines.",
  },
} satisfies Fixture
