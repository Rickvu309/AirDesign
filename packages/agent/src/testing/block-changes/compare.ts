export const compare: Readonly<Record<string, Readonly<Record<string, unknown>>>> = {
  comparison: {
    options: [
      { heading: "Lease", points: "No capital outlay\nHigher cost after year four" },
      { heading: "Buy", points: "$2.4M up front\nAsset on our books" },
      { heading: "Wait a year", points: "Prices may fall\nCapacity short in Q3" },
    ],
    focus: "Buy",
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
}
