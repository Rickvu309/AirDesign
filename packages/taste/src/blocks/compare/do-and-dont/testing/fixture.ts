import type { Fixture } from "../../../../testing/fixture.js"

export const doAndDont = {
  sample: { title: "Make the finding clear and the numbers easy to check" },
  parts: ["titled-box", "list-item", "icon-badge", "picture-mask"],
  deviations: {
    "icon-badge": "The two headings name the sides across all the paired rows.",
    "list-item": "Each do and its matching don't share a row and a divider.",
    "picture-mask": "Each pair explains the fault and the fix in words.",
    "titled-box": "Shared side headings and aligned rows keep each do beside its matching don't.",
  },
} satisfies Fixture
