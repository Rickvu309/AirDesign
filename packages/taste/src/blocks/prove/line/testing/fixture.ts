import type { Fixture } from "../../../../testing/fixture.js"

export const line = {
  sample: {
    title: "Pilot stores ended week 8 ahead of control by 1.2 percentage points",
    subtitle: "Weekly conversion rate in pilot and control stores, weeks 1–8 (%)",
    source: "AirDesign, store conversion pilot dataset (illustrative)",
    marker: "W4",
    markerLabel: "Pilot starts",
  },
  fixtureVariants: {
    values: {
      title: "European providers' share of Europe's cloud market fell from 27% to 13%",
      subtitle: "Share of Europe's cloud infrastructure market, European and US providers, 2017–2025, %",
      source: "AirDesign, cloud market share dataset (illustrative)",
      periods: ["2017", "2018", "2019", "2020", "2021", "2022", "2023", "2024", "2025"],
      series: [
        ["European providers", [27, 22, 18, 16, 15, 15, 13, 15, 14]],
        ["US providers", [55, 61, 64, 66, 68, 70, 71, 71, 72]],
      ],
      focus: "European providers",
      suffix: "%",
      marker: "",
      markerLabel: "",
      values: "key",
    },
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
