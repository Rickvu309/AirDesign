const box = (x, y, w, h) => ({ x, y, w, h, rotation: 0, flipH: false, flipV: false })
const fixed = { w: "fixed", h: "fixed" }
const at = (x, y, w, h) => ({ absolute: true, box: box(x, y, w, h), sizing: fixed })

const sizes = [
  { span: 144, rise: 48 },
  { span: 216, rise: 66 },
  { span: 300, rise: 88 },
]

export function whiskerSpecimens(kit) {
  const cap = kit.number("{part.whisker.cap}")
  const dot = kit.number("{part.point.size}")
  const markY = 53
  const labelWidth = 440

  return sizes.flatMap(({ span, rise }, column) => {
    const bound = (name, value, x) =>
      kit.part("value-label", { name, text: value, side: "none", align: "center" }, at(x - 48, 74, 96, 32))
    const point = (name, x, y, emphasis) =>
      kit.part("point", { name, emphasis }, at(x - dot / 2, y - dot / 2, dot, dot))
    const interval = (emphasis, left = 48) => [
      kit.part("whisker", { name: "Horizontal interval", emphasis }, at(left, markY - cap / 2, span, cap)),
      point("Horizontal estimate", left + span * 0.58, markY, emphasis),
    ]
    const vertical = (emphasis) => {
      const x = 48 + span + 60
      const half = rise / 2
      return [
        kit.part(
          "whisker",
          { name: "Upper whisker", emphasis, orientation: "vertical", caps: "start" },
          at(x - cap / 2, markY - half, cap, half),
        ),
        kit.part(
          "whisker",
          { name: "Lower whisker", emphasis, orientation: "vertical", caps: "end" },
          at(x - cap / 2, markY, cap, half),
        ),
        point("Vertical estimate", x, markY, emphasis),
      ]
    }
    const sample = (name, children, { emphasis = "default", hard, empty } = {}) => ({
      props: { emphasis },
      column,
      hard,
      empty,
      node: { type: "frame", name, props: { box: box(0, 0, 448, 106), sizing: fixed }, children },
    })

    return [
      ...["default", "emphasised", "muted"].map((emphasis) =>
        sample("Interval orientations", [...interval(emphasis), ...vertical(emphasis)], { emphasis }),
      ),
      sample(
        "Interval with a long label",
        [
          ...interval("default", (labelWidth - span) / 2),
          kit.part(
            "label",
            {
              name: "Measure",
              text: "Assessment scores after training",
              size: "caption",
              align: "center",
            },
            at(0, 74, labelWidth, 32),
          ),
        ],
        { hard: "Long text" },
      ),
      sample("Interval without labels", interval("default"), { hard: "Empty text", empty: true }),
      sample(
        "Interval with numeric bounds",
        [...interval("default"), bound("Lower bound", "−0.8", 48), bound("Upper bound", "+1.6", 48 + span)],
        { hard: "Number text" },
      ),
    ]
  })
}
