import type { Fixture } from "../../../../testing/fixture.js"

export const budgetTable = {
  parts: ["header-row", "row", "cell", "label", "value-label", "bar"],
  deviations: {
    bar: "Exact cells distinguish period amounts, subtotals and the grand total.",
  },
} satisfies Fixture
