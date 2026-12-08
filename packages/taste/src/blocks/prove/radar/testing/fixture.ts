import type { Fixture } from "../../../../testing/fixture.js"

export const radar = {
  fixtureVariants: {
    legend: {
      title: "North and South scored within four points on every measure",
      profiles: [
        ["North", [80, 85, 78, 94, 88, 82]],
        ["South", [76, 81, 74, 90, 84, 78]],
      ],
    },
  },
  parts: ["header", "gridline", "line", "point", "label", "legend"],
} satisfies Fixture
