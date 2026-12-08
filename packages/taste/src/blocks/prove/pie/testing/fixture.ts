import type { Fixture } from "../../../../testing/fixture.js"

export const pie = {
  parts: ["header", "slice", "label", "value-label", "leader-line", "legend", "source-line"],
  deviations: {
    legend: "Each slice is named directly, as pie-direct-names asks.",
  },
} satisfies Fixture
