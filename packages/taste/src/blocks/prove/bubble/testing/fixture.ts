import type { Fixture } from "../../../../testing/fixture.js"

export const bubble = {
  sample: {
    title: "Cloud leads in revenue and outgrows Devices",
    peerLabels: ["Licences", "Analytics", "Consulting", "Security", "Payments", "Support", "Marketplace", "Training"],
    source: "AirDesign, product-line revenue and margins dataset, FY25 (illustrative)",
  },
  parts: ["header", "axis", "gridline", "label", "value-label", "source-line", "bubble", "leader-line", "legend"],
  deviations: {
    gridline: "The two labelled scales locate bubbles while their edges stay visible where they overlap.",
  },
} satisfies Fixture
