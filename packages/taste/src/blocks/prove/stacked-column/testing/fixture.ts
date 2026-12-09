import type { Fixture } from "../../../../testing/fixture.js"

export const stackedColumn = {
  fixtureVariants: {
    claim: {
      variant: "100%",
      title: "January to June took about 60% of UK gas every year",
      subtitle: "UK gas consumption by quarter, 1982–1986, % of the year's therms",
      periods: ["1982", "1983", "1984", "1985", "1986"],
      parts: [
        ["Jan–Mar", [0.925, 0.917, 0.989, 1.087, 1.164]],
        ["Apr–Jun", [0.443, 0.516, 0.477, 0.535, 0.613]],
        ["Jul–Sep", [0.215, 0.224, 0.234, 0.282, 0.347]],
        ["Oct–Dec", [0.684, 0.695, 0.73, 0.788, 0.783]],
      ],
      focus: ["Jan–Mar", "Apr–Jun"],
      source: "Durbin and Koopman (2001), UKgas series (R datasets)",
    },
  },
  parts: [
    "header",
    "axis",
    "gridline",
    "label",
    "value-label",
    "source-line",
    "segment",
    "legend",
    "swatch",
    "bracket",
  ],
  deviations: {
    bracket: "Each varying total is printed above its own stack, where it identifies that column.",
    gridline: "The shared zero, named segments and labelled totals give the comparisons.",
    legend: "The stack names its parts beside the last column when they fit. The legend is the fallback for shares.",
    swatch: "Names beside the segments identify the parts directly in both amounts and percentages.",
  },
} satisfies Fixture
