import type { Fixture } from "../../../../testing/fixture.js"

export const positioningMap = {
  sample: {
    source: "U.S. EPA and DOE, 2025 Fuel Economy Guide data",
  },
  parts: ["axis", "point", "logo", "label", "leader-line", "source-line"],
  deviations: {
    logo: "A small dot locates each offering precisely and a text ID links it to its full name.",
  },
} satisfies Fixture
