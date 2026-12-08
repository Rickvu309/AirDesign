import type { Fixture } from "../../../../testing/fixture.js"

export const waffle = {
  parts: ["header", "heat-cell", "label", "value-label", "legend"],
  deviations: {
    legend: "A single series named in the title needs no key. Multiple categories keep the key.",
  },
} satisfies Fixture
