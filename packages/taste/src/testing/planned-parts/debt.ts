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
  caption: ["principles", "statement"],
  definition: ["glossary"],
  gridline: ["radar"],
  header: ["30-60-90", "summary-box"],
  "icon-badge": ["callout-box", "message-with-support"],
  kicker: ["question"],
  label: [
    "assumptions",
    "callout-box",
    "disclaimer",
    "hypothesis",
    "questions-and-answers",
    "situation-complication-resolution",
  ],
  legend: ["dot-plot", "fan-chart", "radar", "survival-curve"],
  "list-item": ["problem-and-solution", "quiz-question", "references", "takeaways", "the-ask"],
  "marker-number": ["quiz-question", "references"],
  "range-bar": [
    {
      block: "dot-plot",
      reason: "Class A. Migrate the spans between paired values to the range-bar part.",
    },
  ],
  row: ["findings-and-implications", "questions-and-answers", "survival-curve"],
  rule: ["glossary"],
  "source-line": ["dot-plot", "fan-chart", "survival-curve", "target-against-actual", "tornado"],
  "status-mark": ["hypothesis"],
  tag: ["recommendation", "themes"],
  "threshold-label": ["target-against-actual"],
  tick: ["survival-curve"],
  "time-axis": ["fan-chart", "survival-curve"],
  "titled-box": ["callout-box", "situation-complication-resolution"],
}
