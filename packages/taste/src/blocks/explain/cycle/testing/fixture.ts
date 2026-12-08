import type { Fixture } from "../../../../testing/fixture.js"

export const cycle = {
  parts: ["node", "cycle-arc", "marker-number"],
  deviations: {
    "marker-number": "Arrows show the order around the loop. The cycle can start at any step.",
  },
} satisfies Fixture
