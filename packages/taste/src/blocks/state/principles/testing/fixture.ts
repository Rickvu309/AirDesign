import type { Fixture } from "../../../../testing/fixture.js"

export const principles = {
  parts: ["marker-number", "header", "caption", "rule"],
  deviations: {
    rule: "Headings and spacing separate the principles.",
  },
  variantProperty: "marker",
} satisfies Fixture
