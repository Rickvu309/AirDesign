import type { Fixture } from "../../../../testing/fixture.js"

export const line = {
  sample: {
    title: "Pilot stores ended week 8 ahead of control by 1.2 percentage points",
    subtitle: "Weekly conversion rate in pilot and control stores, weeks 1–8 (%)",
    source: "AirDesign, store conversion pilot dataset (illustrative)",
    marker: "W4",
    markerLabel: "Pilot starts",
  },
  parts: [
    "header",
    "axis",
    "gridline",
    "label",
    "value-label",
    "source-line",
    "line",
    "point",
    "time-axis",
    "tick",
    "leader-line",
    "legend",
    "axis-break",
  ],
  deviations: {
    "leader-line": "Series names attach directly to the line ends and the gap label sits at its midpoint.",
    legend: "Each line carries its name directly at the end.",
    point: "The default series leave point markers off, as line-markers asks for regular data.",
  },
} satisfies Fixture
