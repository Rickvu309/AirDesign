import type { Fixture } from "../../../../testing/fixture.js"

export const decisionTree = {
  parts: ["node", "branch", "tag"],
  deviations: {
    tag: "Each path ends in its own named outcome.",
  },
} satisfies Fixture
