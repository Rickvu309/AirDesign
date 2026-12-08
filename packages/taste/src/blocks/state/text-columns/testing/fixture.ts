import type { Fixture } from "../../../../testing/fixture.js"

export const textColumns = {
  parts: ["header", "list-item", "rule", "icon-badge"],
  deviations: {
    "icon-badge": "Aligned headings and prose identify and organize the parallel sections.",
    "list-item": "Each heading introduces a single note in prose.",
    rule: "The equal columns are separated by whitespace.",
  },
} satisfies Fixture
