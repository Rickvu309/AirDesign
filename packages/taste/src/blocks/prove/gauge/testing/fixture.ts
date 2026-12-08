import type { Fixture } from "../../../../testing/fixture.js"

export const gauge = {
  sample: {
    title: "Recycling reached 48.2%, 2.7 points short of target",
    subtitle: "Household waste recycling rate, Buckinghamshire, year to June 2025",
    value: 48.2,
    target: 50.9,
  },
  parts: ["slice", "track", "value-label", "label", "threshold-label"],
} satisfies Fixture
