const levels = [0, 1, 2, 3, 4]
const padding = { t: 0, r: 0, b: 0, l: 0 }
const box = (w, h) => ({ x: 0, y: 0, w, h, rotation: 0, flipH: false, flipV: false })

export function ratingSpecimens(kit) {
  const small = kit.number("{part.rating.size.small}")
  const regular = kit.number("{part.rating.size.regular}")
  const large = 2 * regular - small
  const cases = [
    { emphasis: "default" },
    { emphasis: "emphasised" },
    { emphasis: "muted" },
    { hard: "Long text", words: "Commercial operations and capacity review" },
    { hard: "Empty text", words: "" },
    { hard: "Number text", numbered: true },
  ]
  const label = (text) => kit.part("label", { text, size: "caption", fit: "hug" })
  const wrappedCaption = (text) => ({
    type: "frame",
    name: "Wrapped caption",
    props: {
      sizing: { w: "fill", h: "hug" },
      layout: { mode: "column", gap: 0, align: "top-left", padding: { ...padding, t: 4 } },
    },
    children: [kit.part("label", { text, size: "caption" })],
  })
  return cases.flatMap(({ hard, words, numbered, emphasis = "default" }) =>
    ["small", "regular", "regular"].map((size, column) => {
      const mark = (level, treatment = emphasis) =>
        kit.part(
          "rating",
          { name: `Rating ${level} of 4`, level, size, emphasis: treatment },
          column === 2 ? { box: box(large, large) } : undefined,
        )
      const children =
        words === undefined
          ? levels.map((level) => ({
              type: "frame",
              name: `Score ${level}`,
              props: {
                box: box(80, 0),
                sizing: { w: "fixed", h: "hug" },
                layout: { mode: "column", gap: 8, align: "top-center", padding },
              },
              children: [
                mark(level, emphasis === "emphasised" && level !== 3 ? "muted" : emphasis),
                ...(numbered ? [label(String(level))] : []),
              ],
            }))
          : [mark(2), ...(words ? [wrappedCaption(words)] : [])]
      const node = {
        type: "frame",
        name: words === undefined ? "Rating scale" : "Rating with a caption",
        props: {
          box: box(words ? 424 : 0, 97),
          sizing: { w: words ? "fixed" : "hug", h: "fixed" },
          layout: { mode: "row", gap: words ? 16 : 0, align: "top-center", padding },
        },
        children,
      }
      return { hard, props: { size, emphasis }, node, column, empty: words === "" }
    }),
  )
}
