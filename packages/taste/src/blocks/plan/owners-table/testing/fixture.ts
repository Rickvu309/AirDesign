import type { Fixture } from "../../../../testing/fixture.js"

export const ownersTable = {
  parts: ["header-row", "row", "cell", "avatar", "label", "status-mark"],
  deviations: {
    avatar: "Column headings name roles, teams or organisations and can also include a person's name.",
    "status-mark": "Keyed letters show the roles each person or team holds in the task.",
  },
} satisfies Fixture
