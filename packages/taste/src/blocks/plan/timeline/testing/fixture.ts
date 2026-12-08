import type { Fixture } from "../../../../testing/fixture.js"

export const timeline = {
  parts: ["time-axis", "milestone", "card", "label", "caption", "marker-number"],
  deviations: {
    card: "A single rail holds the event markers and each event's text stays beside its marker.",
    "marker-number": "Dates and milestones show the order on the rail.",
  },
} satisfies Fixture
