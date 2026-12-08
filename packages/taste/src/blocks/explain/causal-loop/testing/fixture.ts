import type { Fixture } from "../../../../testing/fixture.js"

export const causalLoop = {
  parts: ["node", "cycle-arc", "tag", "label"],
  deviations: {
    node: "Variables appear as plain names around the feedback arcs.",
  },
} satisfies Fixture
