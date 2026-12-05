const sizes = [
  { size: "word", width: "{part.sparkline.word.width}", height: "{part.sparkline.word.height}" },
  { size: "small", width: 304, height: "{part.sparkline.height.small}" },
  { size: "regular", width: 384, height: "{part.sparkline.height}" },
]

const points = [
  [0, 0.52],
  [0.14, 0.46],
  [0.29, 0.49],
  [0.43, 0.4],
  [0.57, 0.43],
  [0.71, 0.32],
  [0.86, 0.28],
  [1, 0.22],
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
      const textBand = label === "" ? 0 : hard === "Long text" ? 56 : 28
      const gap = label === "" ? 0 : size === "word" ? 28 : 12
      const top = textBand + gap
      const reference = size === "word" || label === "" ? null : 0.78
      const labelTop = reference === null ? 0 : top + h * reference - 14
      const props = { emphasis, size, points, reference }
      return {
        hard,
        props,
        column,
        empty: label === "",
        node: {
          type: "frame",
          name: "Trend specimen",
          props: { box: box(0, 0, 464, Math.max(top + h, labelTop + 28)), sizing: fixed },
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
            ...(emphasis === "emphasised"
              ? [
                  kit.part(
                    "area",
                    {
                      name: "Emphasis",
                      points: points.map((point) => [point[0], point[1], 1]),
                      emphasis: "emphasised",
                      shade: "dark",
                    },
                    { absolute: true, box: box(0, top, w, h), sizing: fixed },
                  ),
                ]
              : []),
            kit.part("sparkline", props, {
              absolute: true,
              box: box(0, top, w, h),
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
                      box: box(w + 16, labelTop, 72, 28),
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
