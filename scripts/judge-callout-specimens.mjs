export function calloutSpecimens(kit) {
  const axis = { kind: "linear", min: 0, max: 1 }
  const padding = { t: 0, r: 0, b: 0, l: 0 }
  const anchor = 0.31
  const charts = [352, 448, 608]
  const longCharts = [512, 512, 512]
  const cases = [
    ...["default", "emphasised", "muted"].map((emphasis) => ({ emphasis, text: "Awaiting pickup" })),
    { hard: "Long text", text: "Still waiting for inspection" },
    { hard: "Empty text", text: "" },
    { hard: "Number text", text: "1,248.75" },
  ]
  return cases.flatMap(({ hard, emphasis = "default", text }) =>
    (hard === "Long text" ? longCharts : charts).map((w, column) => {
      const empty = text === ""
      const x = anchor
      const feature = "Middle bar"
      const bar = (name, end, y) =>
        kit.part(
          "bar",
          { name, emphasis: "muted" },
          { sizing: { w: "fill", h: "fill" }, plot: { x: [0, end], y: [y - 0.06, y + 0.06] } },
        )
      const props = empty
        ? { emphasis, treatment: "anchored", from: feature, fromSite: "r", to: "Leader end", start: "dot" }
        : { emphasis, text, x, y: 0.5 }
      return {
        hard,
        props,
        column,
        empty,
        node: {
          type: "frame",
          name: "Callout on a chart",
          props: {
            box: { x: 0, y: 0, w, h: 90, rotation: 0, flipH: false, flipV: false },
            sizing: { w: "fixed", h: "fixed" },
            layout: { mode: "plot", x: axis, y: axis, padding },
          },
          children: [
            bar("Top bar", x * 0.6, 0.78),
            bar(feature, x, 0.5),
            bar("Bottom bar", x * 0.8, 0.22),
            ...(empty
              ? [
                  {
                    type: "frame",
                    name: props.to,
                    props: {
                      box: { x: 0, y: 0, w: 0, h: 0, rotation: 0, flipH: false, flipV: false },
                      sizing: { w: "fixed", h: "fixed" },
                      plot: { x: x + 48 / w, y: 0.5 },
                    },
                    children: [],
                  },
                ]
              : []),
            kit.part("callout", props, empty ? undefined : { plot: { x: [0, 1], y: [0, 1] } }),
          ],
        },
      }
    }),
  )
}
