import type { Fixture } from "../../../../testing/fixture.js"

export const bumpChart = {
  sample: {
    title: "The app rose from fourth to first for customer contacts",
    source: "AirDesign, first customer contacts by channel, 2021–2025 (illustrative)",
  },
  parts: ["header", "line", "point", "label", "time-axis", "source-line"],
} satisfies Fixture
