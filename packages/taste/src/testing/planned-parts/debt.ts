type DebtEntry = string | { readonly block: string; readonly reason: string }

export const movesInFamilyPr: Readonly<Record<string, readonly DebtEntry[]>> = {
  axis: [
    {
      block: "dot-plot",
      reason: "Class A. Migrate the shared value scale to the axis part.",
    },
    "fan-chart",
    "survival-curve",
    "target-against-actual",
  ],
  gridline: ["radar"],
  legend: ["dot-plot", "fan-chart", "radar", "survival-curve"],
  "range-bar": [
    {
      block: "dot-plot",
      reason: "Class A. Migrate the spans between paired values to the range-bar part.",
    },
  ],
  row: ["survival-curve"],
  "source-line": ["dot-plot", "fan-chart", "survival-curve", "target-against-actual", "tornado"],
  "threshold-label": ["target-against-actual"],
  tick: ["survival-curve"],
  "time-axis": ["fan-chart", "survival-curve"],
}
