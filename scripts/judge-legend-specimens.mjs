const swatch = (words, color, diameter = 32) => ({
  part: "swatch",
  words,
  diameter,
  props: { mark: "square", color },
})

const cases = [
  {
    heading: "Revenue, $M",
    entries: [
      swatch("Cloud", "accent1"),
      swatch("Enterprise", "accent2"),
      swatch("Partner", "accent3"),
      swatch("Public sector", "accent4"),
    ],
  },
  {
    emphasis: "muted",
    heading: "Cost, $M",
    labelEmphasis: "muted",
    entries: [
      swatch("People", "accent1"),
      swatch("Vendors", "accent2"),
      swatch("Facilities", "accent3"),
      swatch("Travel", "accent6"),
    ],
  },
  {
    hard: "Long text",
    heading: "Channel",
    entries: [
      swatch("Enterprise renewals closed this quarter", "accent1", 64),
      swatch("Orders awaiting a manual address check", "accent2", 64),
    ],
  },
  {
    hard: "Number text",
    heading: "Parcels, millions",
    entries: [
      { part: "bubble", words: "80", diameter: 64, props: { look: "chart", size: "known" } },
      { part: "bubble", words: "20", diameter: 40, props: { look: "chart", size: "known" } },
      { part: "bubble", words: "5", diameter: 22, props: { look: "chart", size: "known" } },
    ],
  },
]

export function legendSpecimens(kit) {
  return cases.map(({ emphasis = "default", hard, heading, labelEmphasis, entries }) => ({
    hard,
    props: { emphasis },
    empty: false,
    node: kit.part(
      "legend",
      {
        name: "Key",
        heading,
        flow: "column",
        sampleSize: "proportional",
        emphasis,
        entries: entries.map((entry) => ({ ...entry, ...(labelEmphasis ? { labelEmphasis } : {}) })),
      },
      { sizing: { w: "fill", h: "hug" } },
    ),
  }))
}
