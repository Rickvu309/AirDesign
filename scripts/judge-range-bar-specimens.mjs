const sizes = [
  { width: 300, thickness: 22 },
  { width: 378, thickness: 32 },
  { width: 456, thickness: 42 },
]
const dates = ["12 Feb", "26 Feb"]
const cases = [
  { emphasis: "default", ends: dates },
  { emphasis: "emphasised", ends: dates },
  { emphasis: "muted", ends: dates },
  { hard: "Long text", label: "Contract renewal across all regional suppliers", ends: dates },
  { hard: "Empty text", ends: [] },
  { hard: "Number text", ends: ["$1,248.75", "$2,705.40"] },
]

const fixed = { w: "fixed", h: "fixed" }
const box = (x, y, w, h) => ({ x, y, w, h, rotation: 0, flipH: false, flipV: false })
const at = (x, y, w, h) => ({ absolute: true, box: box(x, y, w, h), sizing: fixed })

export function rangeBarSpecimens(kit) {
  const gap = kit.number("{part.range-bar.gap}")
  const tickWidth = kit.number("{part.reference-line.weight}")
  return cases.flatMap(({ hard, label, emphasis = "default", ends }) =>
    sizes.map(({ width, thickness }, column) => {
      const mid = label ? 84 : 49
      const labelY = mid + 32
      const barBottom = mid + thickness / 2 - gap
      const inset = 12
      const span = width - 2 * inset
      const props = { emphasis, edges: "flush" }
      const caption = (name, text, x, y, w, h, align = "left") =>
        kit.part("label", { name, text, size: "caption", align }, at(x, y, w, h))
      return {
        hard,
        column,
        props,
        empty: ends.length === 0,
        node: {
          type: "frame",
          name: "Interval with endpoint marks",
          props: { box: box(0, 0, width, labelY + 28), sizing: fixed },
          children: [
            ...(label ? [caption("Range name", label, inset, 2, span, 56)] : []),
            kit.part("range-bar", props, at(inset, mid - thickness / 2, span, thickness)),
            ...[inset, width - inset - tickWidth].map((x, index) =>
              kit.part(
                "reference-line",
                { name: index === 0 ? "Start tick" : "End tick", orientation: "vertical", treatment: "axis" },
                at(x, barBottom, tickWidth, labelY - barBottom - 4),
              ),
            ),
            ...ends.map((text, index) =>
              caption(
                index === 0 ? "Low endpoint" : "High endpoint",
                text,
                inset + (index * span) / 2,
                labelY,
                span / 2,
                28,
                index === 0 ? "left" : "right",
              ),
            ),
          ],
        },
      }
    }),
  )
}
