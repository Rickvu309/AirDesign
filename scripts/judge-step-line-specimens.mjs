const sizes = [
  { span: 176, drop: 36 },
  { span: 272, drop: 48 },
  { span: 396, drop: 64 },
]
const height = 124
const longLabelWidth = 280
const box = (x, y, w, h) => ({ x, y, w, h, rotation: 0, flipH: false, flipV: false })
const fixed = { w: "fixed", h: "fixed" }
const at = (x, y, w, h) => ({ absolute: true, box: box(x, y, w, h), sizing: fixed })

function specimen(column, width, children, { emphasis = "default", hard, empty } = {}) {
  return {
    column,
    hard,
    empty,
    props: { emphasis },
    node: {
      type: "frame",
      name: hard ?? "Step line treatments",
      props: { box: box(0, 0, width, height), sizing: fixed },
      children,
    },
  }
}

export function stepLineSpecimens(kit) {
  const weight = kit.number("{part.step-line.weight}")
  const step = (name, emphasis, x, y, w, h) => kit.part("step-line", { name, emphasis }, at(x, y, w, h))
  const label = (text, x, y, width) =>
    kit.part("label", { text, size: "caption" }, { ...at(x, y, width, 0), sizing: { w: "fixed", h: "hug" } })

  return sizes.flatMap(({ span, drop }, column) => {
    const stairs = (emphasis, top) => {
      const first = Math.round(span * 0.29)
      const second = Math.round(span * 0.62)
      const middle = top + drop / 2
      const end = top + drop
      return [
        step("First level", emphasis, 0, top - weight / 2, first, weight),
        step("First drop", emphasis, first - weight / 2, top - weight / 2, weight, drop / 2 + weight),
        step("Second level", emphasis, first, middle - weight / 2, second - first, weight),
        step("Second drop", emphasis, second - weight / 2, middle - weight / 2, weight, drop / 2 + weight),
        step("Final level", emphasis, second, end - weight / 2, span - second, weight),
      ]
    }
    const top = (height - drop) / 2
    const barWidth = Math.round(span * 0.16)
    const barMid = Math.round((span - barWidth) / 2)
    const barEnd = span - barWidth
    const low = 76
    const high = low - drop / 2
    const base = 100
    const bar = (name, tone, x, y, h) => kit.part("bar", { name, orientation: "vertical", tone }, at(x, y, barWidth, h))

    return [
      ...["default", "emphasised", "muted"].map((emphasis) =>
        specimen(column, span, stairs(emphasis, top), { emphasis }),
      ),
      specimen(
        column,
        Math.max(span, longLabelWidth),
        [label("Relapse-free survival after second-line treatment", 0, 6, longLabelWidth), ...stairs("emphasised", 70)],
        { hard: "Long text" },
      ),
      specimen(
        column,
        span,
        [
          step("Leading connector", "default", barWidth, low - weight / 2, barMid - barWidth, weight),
          step(
            "Trailing connector",
            "default",
            barMid + barWidth,
            high - weight / 2,
            barEnd - barMid - barWidth,
            weight,
          ),
          bar("Opening total", "total", 0, low, base - low),
          bar("Increase", "positive", barMid, high, low - high),
          bar("Closing total", "total", barEnd, high, base - high),
        ],
        { hard: "Empty text", empty: true },
      ),
      specimen(column, span + 80, [...stairs("emphasised", top), label("62.4%", span + 12, top + drop - 13, 68)], {
        hard: "Number text",
      }),
    ]
  })
}
