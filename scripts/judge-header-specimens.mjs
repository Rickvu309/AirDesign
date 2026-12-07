const cases = [
  { emphasis: "default", text: "Our solution" },
  { emphasis: "emphasised", text: "Intended results" },
  { emphasis: "muted", text: "Planned work" },
  { hard: "Long text", text: "We need $14M to open 40 stores" },
  { hard: "Empty text", text: "" },
  { hard: "Number text", text: "1,248.75" },
]

const sizes = [
  ["regular", 300],
  ["regular", 600],
  ["large", 640],
]

export function headerSpecimens(kit) {
  return cases.flatMap(({ hard, emphasis = "default", text }) =>
    sizes.map(([size, width], column) => {
      const props = { name: "Header", text, emphasis, size }
      const node = kit.part("header", props, {
        box: { x: 0, y: 0, w: width, h: 0, rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "hug" },
      })
      return { hard, props, node, column, empty: text === "" }
    }),
  )
}
