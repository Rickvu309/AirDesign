const sizes = [
  { span: 220, drop: 36 },
  { span: 320, drop: 48 },
  { span: 460, drop: 64 },
]
const height = 124
const longLabelWidth = 280
const box = (x, y, w, h) => ({ x, y, w, h, rotation: 0, flipH: false, flipV: false })
const fixed = { w: "fixed", h: "fixed" }
const at = (x, y, w, h) => ({ absolute: true, box: box(x, y, w, h), sizing: fixed })

function specimen(column, width, children, { emphasis = "default", hard, empty, tall = height } = {}) {
  return {
    column,
    hard,
    empty,
    props: { emphasis },
    node: {
      type: "frame",
      name: hard ?? "Step line treatments",
      props: { box: box(0, 0, width, tall), sizing: fixed },
      children,
    },
  }
}

export function stepLineSpecimens(kit) {
  const weight = kit.number("{part.step-line.weight}")
  const step = (name, emphasis, x, y, w, h) => kit.part("step-line", { name, emphasis }, at(x, y, w, h))
  const label = (text, x, y, width, emphasis = "default") =>
    kit.part("label", { text, size: "caption", emphasis }, { ...at(x, y, width, 0), sizing: { w: "fixed", h: "hug" } })

  return sizes.flatMap(({ span, drop }, column) => {
    const wide = span + 132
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
    const rising = (emphasis, bottom) => {
      const rise = drop / 3
      const run = span / 4
      return [0, 1, 2, 3].flatMap((index) => {
        const level = bottom - rise * index
        const x = Math.round(run * index)
        const next = Math.round(run * (index + 1))
        const tread = step(`Level ${index + 1}`, emphasis, x, level - weight / 2, next - x, weight)
        if (index === 3) return [tread]
        return [
          tread,
          step(`Rise ${index + 1}`, emphasis, next - weight / 2, level - rise - weight / 2, weight, rise + weight),
        ]
      })
    }
    return [
      ...["default", "emphasised", "muted"].map((emphasis) =>
        specimen(
          column,
          wide,
          [...stairs(emphasis, top), label("Control", span + 12, top + drop - 13, 120, emphasis)],
          { emphasis },
        ),
      ),
      specimen(
        column,
        wide,
        [label("Relapse-free survival after second-line treatment", 0, 0, longLabelWidth), ...stairs("emphasised", 88)],
        { hard: "Long text", tall: 88 + drop },
      ),
      specimen(column, wide, rising("default", top + drop), {
        hard: "Empty text",
        empty: true,
      }),
      specimen(column, wide, [...stairs("emphasised", top), label("62.4%", span + 12, top + drop - 13, 68)], {
        hard: "Number text",
      }),
    ]
  })
}
