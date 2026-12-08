import type { Fixture } from "../../../../testing/fixture.js"

export const rolloutMap = {
  sample: {
    sites: [["London", -0.128, 51.507]],
    source: "UK outpatient letters rollout schedule (AirDesign demo, 2027)",
  },
  parts: ["region", "legend", "label", "tag", "source-line"],
  deviations: {
    tag: "The label attached to each region names its phase and the key explains the phase colours.",
  },
} satisfies Fixture
