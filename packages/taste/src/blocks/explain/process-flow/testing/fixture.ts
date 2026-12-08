import type { Fixture } from "../../../../testing/fixture.js"

export const processFlow = {
  variantSamples: {
    chevron: {
      steps: [
        { name: "Collect samples", how: "Draw water at each outlet" },
        { name: "Log samples", how: "Match bottle IDs to sites" },
        { name: "Run tests", how: "Measure lead and copper" },
        { name: "Verify results", how: "Check readings against controls" },
        { name: "Release report", how: "Send signed results to site leads" },
      ],
      focus: "Run tests",
    },
  },
  parts: ["node", "flow-arrow", "marker-number", "chevron"],
  deviations: {
    "marker-number": "Arrows establish one order and emphasis identifies the current step.",
  },
} satisfies Fixture
