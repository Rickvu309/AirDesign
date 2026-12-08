import type { Fixture } from "../../../../testing/fixture.js"

export const area = {
  sample: {
    title: "Online reached 45% of orders in 2025",
    source: "AirDesign, retail order volumes by channel, 2016–2025 (illustrative)",
  },
  parts: ["header", "axis", "gridline", "label", "value-label", "source-line", "area", "line", "time-axis", "legend"],
  deviations: {
    "value-label": "The numeric scale gives the levels and the bands carry their names.",
  },
} satisfies Fixture
