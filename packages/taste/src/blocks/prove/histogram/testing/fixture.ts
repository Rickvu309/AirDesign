import type { Fixture } from "../../../../testing/fixture.js"

export const histogram = {
  sample: {
    title: "14% of claims take 12 weeks or more to pay",
    source: "AirDesign, home insurance claim payment times, FY26 (illustrative)",
  },
  parts: ["header", "axis", "gridline", "label", "value-label", "source-line", "bar", "reference-line"],
  deviations: {
    gridline: "Each bin prints its count and starts at the common zero.",
  },
} satisfies Fixture
