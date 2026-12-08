import type { Fixture } from "../../../../testing/fixture.js"

export const flowchart = {
  parts: ["node", "arrow", "tag"],
  deviations: {
    tag: "Node shapes identify starts, decisions, steps and ends. The exits carry answer labels.",
  },
} satisfies Fixture
