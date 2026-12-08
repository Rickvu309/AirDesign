import type { Fixture } from "../../../../testing/fixture.js"

export const list = {
  variantSamples: {
    number: {
      heading: "Top complaints by share of customer interviews",
      items: [
        "Unclear delivery dates · 42%",
        "Slow postal returns · 35%",
        "Different prices in the app · 28%",
        "Hard-to-find loyalty points · 21%",
        "Late replies from live chat · 14%",
      ],
    },
  },
  parts: ["list-item", "header"],
  variantProperty: "marker",
  defaultVariant: "bullet",
} satisfies Fixture
