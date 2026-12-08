import type { Fixture } from "../../../../testing/fixture.js"

export const comparison = {
  variantSamples: {
    versus: {
      title: "Shared dispatch would assign jobs as calls arrive",
      options: [
        {
          heading: "Current · Branch dispatch",
          points: "Branches assign jobs overnight\nEach branch uses its own queue\nUrgent calls wait for a planner",
        },
        {
          heading: "Proposed · Shared dispatch",
          points:
            "One team assigns jobs as calls arrive\nAll branches use a shared queue\nUrgent calls go to the next free crew",
        },
      ],
      focus: "Proposed · Shared dispatch",
    },
  },
  parts: ["titled-box", "header", "list-item", "rule"],
} satisfies Fixture
