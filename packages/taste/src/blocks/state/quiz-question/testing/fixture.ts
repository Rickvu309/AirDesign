import type { Fixture } from "../../../../testing/fixture.js"

export const quizQuestion = {
  parts: ["header", "list-item", "marker-number", "tag"],
  deviations: {
    tag: "A tick and the words Correct answer identify the answer in the optional answer key.",
  },
} satisfies Fixture
