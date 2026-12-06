const diameters = [48, 64, 76]
const hole = 0.6
const cases = [
  { emphasis: "default", to: 0.44, label: "**44%** Regional revenue" },
  { emphasis: "emphasised", to: 0.44, label: "**44%** Regional revenue" },
  { emphasis: "muted", to: 0.44, label: "**44%** Regional revenue" },
  { hard: "Long text", to: 0.48, label: "**48%** Orders awaiting independent quality review" },
  { hard: "Empty text", to: 0.28, label: "" },
  { hard: "Number text", to: 1, label: "**100%**" },
]

const box = (x, y, w, h) => ({ x, y, w, h, rotation: 0, flipH: false, flipV: false })
const fixed = { w: "fixed", h: "fixed" }
const ringAt = (inset, diameter) => ({ absolute: true, box: box(inset, inset, diameter, diameter), sizing: fixed })

export function sliceSpecimens(kit) {
  return cases.flatMap(({ hard, label, to, emphasis = "default" }) =>
    diameters.map((diameter, column) => {
      const props = { to, hole, emphasis }
      const ringWidth = (diameter * (1 - hole)) / 2
      const trackInset = ringWidth / 4
      const trackDiameter = diameter - 2 * trackInset
      const trackHole = (diameter * hole + 2 * trackInset) / trackDiameter
      const chart = [
        ...(to < 1
          ? [
              kit.part(
                "slice",
                { name: "Remainder", from: to, to: 1, hole: trackHole, shade: "lightest" },
                ringAt(trackInset, trackDiameter),
              ),
            ]
          : []),
        kit.part("slice", { name: "Share", ...props }, ringAt(0, diameter)),
      ]
      return {
        hard,
        props,
        column,
        empty: label === "",
        node: {
          type: "frame",
          name: "Share of a whole",
          props: {
            box: box(0, 0, 464, 0),
            sizing: { w: "fixed", h: "hug" },
            layout: { mode: "column", gap: 8, padding: { t: 0, r: 0, b: 0, l: 0 }, align: "top-center" },
          },
          children: [
            {
              type: "frame",
              name: "Chart",
              props: { box: box(0, 0, diameter, diameter), sizing: fixed },
              children: chart,
            },
            ...(label === ""
              ? []
              : [kit.part("label", { name: "Share label", text: label, size: "caption", align: "center" })]),
          ],
        },
      }
    }),
  )
}
