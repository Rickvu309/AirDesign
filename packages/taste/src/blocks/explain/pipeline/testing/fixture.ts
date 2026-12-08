import type { Fixture } from "../../../../testing/fixture.js"

export const pipeline = {
  parts: ["node", "flow-arrow", "icon-badge", "tag"],
  deviations: {
    "icon-badge": "Named processing stages and workload paths identify what happens at each stage.",
    tag: "The route labels name their workloads and emphasis identifies the stage in focus.",
  },
} satisfies Fixture
