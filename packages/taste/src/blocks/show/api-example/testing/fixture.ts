import type { Fixture } from "../../../../testing/fixture.js"

export const apiExample = {
  parts: ["panel", "code-snippet", "code-mark", "arrow", "label"],
  deviations: {
    arrow: "Named Request and Response panels appear in reading order under the same operation.",
  },
} satisfies Fixture
