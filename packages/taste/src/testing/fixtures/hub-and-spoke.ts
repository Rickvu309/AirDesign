import type { Fixture } from "../fixture.js"

export const hubAndSpoke = {
  parts: ["node", "connector", "label", "icon-badge"],
  deviations: {
    "icon-badge": "Equal named nodes show that the spokes have the same role.",
  },
} satisfies Fixture
