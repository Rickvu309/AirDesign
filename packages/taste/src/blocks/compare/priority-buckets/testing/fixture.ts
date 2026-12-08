import type { Fixture } from "../../../../testing/fixture.js"

export const priorityBuckets = {
  parts: ["titled-box", "list-item", "tag"],
  deviations: {
    tag: "The bucket heading states the priority for every item under it.",
  },
} satisfies Fixture
