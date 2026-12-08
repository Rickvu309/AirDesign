import type { Fixture } from "../../../../testing/fixture.js"

export const calendar = {
  parts: ["header-row", "cell", "label", "tag"],
  deviations: {
    tag: "Each event appears as text in its date cell. The note names events whose dates are still open.",
  },
} satisfies Fixture
