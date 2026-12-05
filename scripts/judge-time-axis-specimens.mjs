const spans = [240, 360, 560]
const inset = 56
const height = 112
const railY = 40
const labelRoom = 112
const box = (x, y, w, h) => ({ x, y, w, h, rotation: 0, flipH: false, flipV: false })
const at = (x, y, w, h, heightSizing = "fixed") => ({
  absolute: true,
  box: box(x, y, w, h),
  sizing: { w: "fixed", h: heightSizing },
})

const cases = [
  { years: ["2022", "2023", "2024", "2025"] },
  { hard: "Long text", years: ["Pilot", "Regional launch", "National roll-out"], share: 0.5 },
  { hard: "Empty text", years: [], empty: true },
  { hard: "Number text", years: ["FY27", "FY28", "FY29", "FY30"] },
]

export function timeAxisSpecimens(kit) {
  const rail = kit.number("{part.time-axis.height}")
  const dot = kit.number("{part.milestone.size}")
  return cases.flatMap(({ hard, years, empty, share = 1 }) =>
    spans.map((span, column) => {
      const width = span + inset * 2
      const step = years.length > 1 ? span / (years.length - 1) : 0
      const room = years.length > 1 ? step : span
      const xOf = (index) => inset + index * step
      const labelWidth = Math.max(room * share, labelRoom)
      return {
        hard,
        empty,
        column,
        props: { emphasis: "default" },
        node: {
          type: "frame",
          name: hard ?? "Time axis",
          props: { box: box(0, 0, width, height), sizing: { w: "fixed", h: "fixed" } },
          children: [
            kit.part("time-axis", { name: "Axis" }, at(inset, railY - rail / 2, span, rail)),
            ...years.map((year, index) =>
              kit.part("milestone", { name: `Marker: ${year}` }, at(xOf(index) - dot / 2, railY - dot / 2, dot, dot)),
            ),
            ...years.map((year, index) =>
              kit.part(
                "label",
                { name: `Date: ${year}`, text: year, size: "caption", emphasis: "muted", align: "center" },
                at(xOf(index) - labelWidth / 2, railY + dot / 2 + 12, labelWidth, 0, "hug"),
              ),
            ),
          ],
        },
      }
    }),
  )
}
