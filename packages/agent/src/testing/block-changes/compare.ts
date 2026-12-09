import { blocks } from "@airdesign/taste"

const positioningMap = blocks().find(({ name }) => name === "positioning-map")!

export const compare: Readonly<Record<string, Readonly<Record<string, unknown>>>> = {
  comparison: {
    options: [
      { heading: "Lease", points: "No capital outlay\nHigher cost after year four" },
      { heading: "Buy", points: "$2.4M up front\nAsset on our books" },
      { heading: "Wait a year", points: "Prices may fall\nCapacity short in Q3" },
    ],
    focus: "Buy",
  },
  "gap-analysis": { better: "higher" },
  "head-to-head": { focus: "Renewals (%, higher)" },
  "maturity-assessment": {
    period: "Q4 2026 assessment and Q1 2027 targets",
  },
  "peer-strip": {
    benchmark: 94,
  },
  "positioning-map": {
    focal: positioningMap.props.focal!.default,
    subtitle: "2025 EPA estimates for U.S. electric SUVs",
  },
  "risk-matrix": { period: "five years", zones: "none" },
  "test-result": { treatmentResult: 63.6, interval: [1.1, 3.7] },
  "trade-off-scale": {
    position: 4,
  },
  "two-by-two": {
    yAxis: "Impact",
    xAxis: "Ease",
    quadrants: [
      { action: "Plan", members: "New pricing" },
      { action: "Do now", members: "Self checkout\nLocal ranges" },
      { action: "Drop", members: "Loyalty app" },
      { action: "Batch", members: "Shelf labels" },
    ],
    focus: "Do now",
  },
  "vendor-shortlist": { subtitle: "UK payroll pilot, June 2026: accuracy and recovery" },
}
