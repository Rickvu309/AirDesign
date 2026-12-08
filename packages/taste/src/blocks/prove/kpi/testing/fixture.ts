import type { Fixture } from "../../../../testing/fixture.js"

export const kpi = {
  variantSamples: {
    row: {
      figures: [
        { value: "41%", label: "Nordics gross margin", reference: "+6 pts vs plan" },
        { value: "$18M", label: "Nordics quarterly revenue", reference: "+$2M vs plan" },
        { value: "92%", label: "Nordics renewal rate", reference: "−3 pts vs plan" },
      ],
    },
  },
  parts: ["big-number", "label", "delta"],
  variantProperty: "emphasis",
} satisfies Fixture
