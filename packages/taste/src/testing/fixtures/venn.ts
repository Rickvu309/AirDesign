import type { Fixture } from "../fixture.js"

export const venn = {
  parts: ["set", "label", "callout"],
  deviations: {
    callout: "The name inside each set or intersection identifies it directly.",
  },
} satisfies Fixture
