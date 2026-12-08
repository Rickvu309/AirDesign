import type { Fixture } from "../../../../testing/fixture.js"

export const butterfly = {
  parts: ["header", "bar", "label", "value-label", "legend", "source-line"],
  deviations: {
    legend: "Each of the two mirrored halves is named directly.",
  },
} satisfies Fixture
