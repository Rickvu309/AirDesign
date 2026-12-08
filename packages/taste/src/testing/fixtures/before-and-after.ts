import type { Fixture } from "../fixture.js"

export const beforeAndAfter = {
  parts: ["titled-box", "label", "arrow", "picture-mask", "delta"],
  deviations: {
    "picture-mask": "Aligned text rows describe what each state was like for the same aspect.",
    "titled-box": "One heading names each state above all the matched rows.",
  },
} satisfies Fixture
