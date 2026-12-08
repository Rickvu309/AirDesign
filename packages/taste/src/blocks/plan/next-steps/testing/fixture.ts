import type { Fixture } from "../../../../testing/fixture.js"

export const nextSteps = {
  parts: ["list-item", "marker-number", "label", "avatar", "tag"],
  deviations: {
    avatar: "The owner label can name a person or a group.",
    tag: "The owner and due date are written on each action. The block shows immediate steps.",
  },
} satisfies Fixture
