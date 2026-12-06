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
  { hard: "Empty text", words: "" },
  { hard: "Number text" },
]

export function bubbleSpecimens(kit) {
  return cases.flatMap(({ hard, words, emphasis = "default" }) =>
    sizes.map(({ diameter, value }, column) => {
      const props = { emphasis }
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
                diameter,
                words: words ?? value,
                props,
                ...(emphasis === "muted" ? { labelEmphasis: "muted" } : {}),
              },
            ],
          },
          {
            box: { x: 0, y: 0, w: 328, h: 0, rotation: 0, flipH: false, flipV: false },
            sizing: { w: "fixed", h: "hug" },
          },
        ),
      }
    }),
  )
}
