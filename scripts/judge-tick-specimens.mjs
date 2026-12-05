const tickWidths = [340, 432, 600]
const tickSpan = { min: -16, max: 116 }

export function tickSpecimens(kit) {
  const positions = [0, 25, 50, 75, 100]
  const percent = positions.map((at) => `${at}%`)
  const cases = [
    ...["default", "emphasised", "muted"].map((emphasis) => ({ emphasis, labels: percent, at: positions })),
    { hard: "Long text", labels: ["", "1,248,750,001.75", ""], at: [0, 50, 100] },
    { hard: "Empty text", labels: ["0%", "25%", "", "75%", "100%"], at: positions },
    { hard: "Number text", labels: ["0", "625", "1,250", "1,875", "2,500"], at: positions },
  ]
  return cases.flatMap(({ hard, emphasis = "default", labels, at }) =>
    tickWidths.map((width, column) => ({
      hard,
      column,
      props: { emphasis },
      node: {
        type: "frame",
        name: "Tick scale",
        props: {
          box: { x: 0, y: 0, w: width, h: 108, rotation: 0, flipH: false, flipV: false },
          sizing: { w: "fixed", h: "fixed" },
          layout: {
            mode: "plot",
            x: { kind: "linear", ...tickSpan },
            y: { kind: "linear", min: 0, max: 1 },
            padding: { t: 20, r: 8, b: 68, l: 8 },
          },
        },
        children: [
          kit.part("value-axis", { side: "bottom", at: 0, baseline: "default", ticks: [] }),
          ...at.map((position, index) =>
            kit.part(
              "tick",
              {
                name: `Tick ${position}`,
                text: labels[index],
                side: "bottom",
                spacing: "outside",
                mark: "long",
                emphasis: emphasis === "emphasised" && position !== 50 ? "muted" : emphasis,
              },
              { plot: { x: position, y: 0 } },
            ),
          ),
        ],
      },
    })),
  )
}
