type DebtEntry = string | { readonly block: string; readonly reason: string }

export const movesInFamilyPr: Readonly<Record<string, readonly DebtEntry[]>> = {
  axis: [
    {
      block: "dot-plot",
      reason: "Class A. Migrate the shared value scale to the axis part.",
    },
    "target-against-actual",
  ],
  gridline: ["radar"],
  "range-bar": [
    {
      block: "dot-plot",
      reason: "Class A. Migrate the spans between paired values to the range-bar part.",
    },
  ],
  row: ["survival-curve"],
  "threshold-label": ["target-against-actual"],
  "time-axis": ["fan-chart", "survival-curve"],
}
