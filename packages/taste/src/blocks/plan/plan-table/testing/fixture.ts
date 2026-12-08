import type { Fixture } from "../../../../testing/fixture.js"

export const planTable = {
  parts: ["header-row", "row", "cell", "label", "status-mark", "tag"],
  deviations: {
    "status-mark": "An optional status column gives defined states in words.",
    tag: "An optional status column lets the author write the defined states directly in the cells.",
  },
} satisfies Fixture
