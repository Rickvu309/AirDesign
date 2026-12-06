const swatch = (words, color) => ({
  part: "swatch",
  words,
  props: { mark: "square", color },
})

const cases = [
  {
    heading: "Revenue, $M",
    entries: [
      swatch("Cloud", "accent1"),
      swatch("Enterprise", "accent6"),
      swatch("Partner", "accent2"),
      swatch("Public sector", "accent5"),
    ],
  },
  {
    emphasis: "muted",
    heading: "Cost, $M",
    labelEmphasis: "muted",
    entries: [
      swatch("People", "accent1"),
      swatch("Vendors", "accent6"),
      swatch("Facilities", "accent2"),
      swatch("Travel", "accent5"),
    ],
  },
  {
    hard: "Long text",
    heading: "Channel",
    sampleSize: "proportional",
    entries: [
      swatch("Enterprise renewals closed this quarter after the annual pricing review", "accent1"),
      swatch("Orders awaiting a manual address check before the warehouse can ship", "accent6"),
    ],
  },
  {
    hard: "Number text",
    heading: "Parcels, millions",
    sampleSize: "proportional",
    entries: [
      { part: "bubble", words: "80", diameter: 64, props: { look: "chart", size: "known" } },
      { part: "bubble", words: "20", diameter: 40, props: { look: "chart", size: "known" } },
      { part: "bubble", words: "5", diameter: 22, props: { look: "chart", size: "known" } },
    ],
  },
]

export function legendSpecimens(kit) {
  return cases.map(({ emphasis = "default", hard, heading, labelEmphasis, sampleSize = "square", entries }) => ({
    hard,
    props: { emphasis },
    empty: false,
    node: kit.part(
      "legend",
      {
        name: "Key",
        heading,
        flow: "column",
        sampleSize,
        emphasis,
        entries: entries.map((entry) => ({ ...entry, ...(labelEmphasis ? { labelEmphasis } : {}) })),
      },
      { sizing: { w: "fill", h: "hug" } },
    ),
  }))
}
