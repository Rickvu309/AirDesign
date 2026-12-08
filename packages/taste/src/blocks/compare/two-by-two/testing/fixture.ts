import type { Fixture } from "../../../../testing/fixture.js"

export const twoByTwo = {
  parts: ["axis", "cell", "label", "point", "arrow"],
  deviations: {
    point: "Items belong to quadrants. Their positions within a quadrant have no meaning.",
  },
} satisfies Fixture
