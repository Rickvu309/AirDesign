const diameters = [56, 80, 104]
const hole = 0.6
const cases = [
  { emphasis: "default", to: 0.44, label: "**44%** Regional revenue" },
  { emphasis: "emphasised", to: 0.44, label: "**44%** Regional revenue" },
  { emphasis: "muted", to: 0.44, label: "**44%** Regional revenue" },
  { hard: "Long text", turn: "half", to: 0.48, label: "**48%** Orders awaiting independent quality review" },
  { hard: "Empty text", to: 0.28, label: "" },
  { hard: "Number text", to: 1, label: "**100%**" },
]

const box = (x, y, w, h) => ({ x, y, w, h, rotation: 0, flipH: false, flipV: false })
const fixed = { w: "fixed", h: "fixed" }

export function sliceSpecimens(kit) {
  return cases.flatMap(({ hard, label, to, turn = "full", emphasis = "default" }) =>
    diameters.map((diameter, column) => {
      const props = { to, turn, hole, emphasis }
      const height = turn === "half" ? diameter / 2 : diameter
      const position = { absolute: true, box: box(0, 0, diameter, height), sizing: fixed }
      const chart = [
        ...(to < 1
          ? [kit.part("slice", { name: "Remainder", from: to, to: 1, hole, turn, shade: "lightest" }, position)]
          : []),
        kit.part("slice", { name: "Share", ...props }, position),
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
              props: { box: box(0, 0, diameter, height), sizing: fixed },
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
