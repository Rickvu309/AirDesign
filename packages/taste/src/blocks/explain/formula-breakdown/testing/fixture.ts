import type { Fixture } from "../../../../testing/fixture.js"

export const formulaBreakdown = {
  parts: ["equation", "bracket", "label", "callout"],
  deviations: {
    bracket: "A lead-in and aligned rows group the symbol definitions under the equation.",
    callout: "The definition repeats each symbol so the reader can find its meaning in the aligned rows.",
  },
} satisfies Fixture
