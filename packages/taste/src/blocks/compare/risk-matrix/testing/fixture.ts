import type { Fixture } from "../../../../testing/fixture.js"

export const riskMatrix = {
  parts: ["cell", "heat-cell", "axis", "point", "label"],
  deviations: {
    point: "Each risk ID sits in its assigned cell. Its position within that cell has no meaning.",
  },
} satisfies Fixture
