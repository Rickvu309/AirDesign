import type { Fixture } from "../../../../testing/fixture.js"

export const framework = {
  parts: ["titled-box", "header", "list-item", "icon-badge"],
  deviations: {
    "icon-badge": "Each named box holds the finding for one element of the framework in the model's order.",
  },
} satisfies Fixture
