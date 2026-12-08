import type { Fixture } from "../../../../testing/fixture.js"

export const kanban = {
  parts: ["titled-box", "card", "tag", "avatar"],
  deviations: {
    avatar: "The owner appears by name on the work card.",
  },
} satisfies Fixture
