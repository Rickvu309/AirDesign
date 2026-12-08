import type { Fixture } from "../../../../testing/fixture.js"

export const costBenefit = {
  sample: { title: "Estimated benefits exceed costs by £4.1m over ten years" },
  parts: ["bar", "label", "value-label", "operator", "big-number"],
  deviations: {
    "big-number": "An equals sign and a bold label set the net value apart on the common scale.",
  },
} satisfies Fixture
