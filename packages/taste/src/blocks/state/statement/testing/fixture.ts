import type { Fixture } from "../../../../testing/fixture.js"

export const statement = {
  parts: ["header", "kicker", "rule", "caption"],
  deviations: {
    rule: "Type weight and spacing distinguish the statement from any supporting text.",
  },
} satisfies Fixture
