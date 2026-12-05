const sizes = [
  { size: "word", width: "{part.sparkline.word.width}", height: "{part.sparkline.word.height}" },
  { size: "small", width: 304, height: "{part.sparkline.height.small}" },
  { size: "regular", width: 384, height: "{part.sparkline.height}" },
]

const points = [
  [0, 0.82],
  [0.14, 0.68],
  [0.29, 0.71],
  [0.43, 0.53],
  [0.57, 0.59],
  [0.71, 0.43],
  [0.86, 0.39],
  [1, 0.2],
]

const cases = [
  ...["default", "emphasised", "muted"].map((emphasis) => ({ emphasis, label: "On-time delivery" })),
  { hard: "Long text", label: "Orders delivered on the promised day across all regions" },
  { hard: "Empty text", label: "" },
  { hard: "Number text", label: "96.1%" },
]

const box = (x, y, w, h) => ({ x, y, w, h, rotation: 0, flipH: false, flipV: false })
const fixed = { w: "fixed", h: "fixed" }

export function sparklineSpecimens(kit) {
  return cases.flatMap(({ hard, emphasis = "default", label }) =>
    sizes.map(({ size, width, height }, column) => {
      const w = typeof width === "number" ? width : kit.number(width)
      const h = kit.number(height)
      const captionHeight = label === "" ? 0 : hard === "Long text" ? 56 : 28
      const reference = size === "word" || label === "" ? null : 0.5
      const props = { emphasis, size, points, reference }
      return {
        hard,
        props,
        column,
        empty: label === "",
        node: {
          type: "frame",
          name: "Trend specimen",
          props: { box: box(0, 0, 464, captionHeight + h), sizing: fixed },
          children: [
            ...(label === ""
              ? []
              : [
                  kit.part(
                    "label",
                    { name: "Measure", text: label, size: "caption" },
                    {
                      absolute: true,
                      box: box(0, 0, 340, 0),
                      sizing: { w: "fixed", h: "hug" },
                    },
                  ),
                ]),
            kit.part("sparkline", props, {
              absolute: true,
              box: box(0, captionHeight, w, h),
              sizing: fixed,
            }),
            ...(reference === null
              ? []
              : [
                  kit.part(
                    "label",
                    { name: "Target", text: "Target", size: "caption", emphasis: "muted" },
                    {
                      absolute: true,
                      box: box(w + 12, captionHeight + h * reference - 14, 64, 28),
                      sizing: fixed,
                    },
                  ),
                ]),
          ],
        },
      }
    }),
  )
}
