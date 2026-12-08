import type { Fixture } from "../../../../testing/fixture.js"

export const lessonPlan = {
  parts: ["row", "label", "value-label", "tag", "time-axis"],
  deviations: {
    tag: "The ordered rows say what happens during each activity and how long it takes.",
    "time-axis": "The ordered rows give activity durations and the session total.",
  },
} satisfies Fixture
