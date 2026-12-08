import type { Fixture } from "../../../../testing/fixture.js"

export const decisionsNeeded = {
  parts: ["row", "label", "tag", "avatar", "marker-number"],
  deviations: {
    avatar: "The decider column names the person or body responsible.",
    "marker-number": "The decision text identifies each independent ask. The rows have no ordinal priority.",
  },
} satisfies Fixture
