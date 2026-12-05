const sizes = [
  { diameter: 26, value: "10" },
  { diameter: 52, value: "40" },
  { diameter: 78, value: "90" },
]
const cases = [
  { words: "North hub" },
  { words: "**North hub**", emphasis: "emphasised" },
  { words: "North hub", emphasis: "muted" },
  { hard: "Long text", words: "Northern distribution and fulfilment centre" },
  { hard: "Empty text", words: "", look: "map", size: "unknown" },
  { hard: "Number text", look: "map" },
]

export function bubbleSpecimens(kit) {
  return cases.flatMap(({ hard, words, emphasis = "default", look = "chart", size = "known" }) =>
    sizes.map(({ diameter, value }, column) => {
      const props = { emphasis, look, size }
      return {
        hard,
        props,
        column,
        node: kit.part(
          "legend",
          {
            flow: "column",
            sampleSize: "proportional",
            entries: [
              {
                part: "bubble",
                diameter: size === "unknown" ? kit.number("{part.bubble.smallest}") : diameter,
                words: words ?? value,
                props,
                ...(emphasis === "muted" ? { labelEmphasis: "muted" } : {}),
              },
            ],
          },
          {
            box: { x: 0, y: 0, w: 392, h: 0, rotation: 0, flipH: false, flipV: false },
            sizing: { w: "fixed", h: "hug" },
          },
        ),
      }
    }),
  )
}
