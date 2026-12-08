import type { Fixture } from "../../../../testing/fixture.js"

export const hubAndSpoke = {
  parts: ["node", "connector", "label", "icon-badge"],
  deviations: {
    "icon-badge": "Equal named nodes show that the spokes have the same role.",
  },
} satisfies Fixture
