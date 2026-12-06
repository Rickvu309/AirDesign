const tickWidths = [376, 432, 520]
const tickSpan = { min: -12, max: 112 }

export function tickSpecimens(kit) {
  const positions = [0, 25, 50, 75, 100]
  const percent = positions.map((at) => `${at}%`)
  const cases = [
    ...["default", "emphasised", "muted"].map((emphasis) => ({ emphasis, labels: percent, at: positions })),
    { hard: "Long text", labels: ["0%", "", "1,248,750,001.75", "", "100%"], at: positions },
    { hard: "Empty text", labels: ["0%", "25%", "", "75%", "100%"], at: positions },
    { hard: "Number text", labels: ["200", "400", "600", "800", "1,000"], at: positions },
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
          box: { x: 0, y: 0, w: width, h: 84, rotation: 0, flipH: false, flipV: false },
          sizing: { w: "fixed", h: "fixed" },
          layout: {
            mode: "plot",
            x: { kind: "linear", ...tickSpan },
            y: { kind: "linear", min: 0, max: 1 },
            padding: { t: 0, r: 0, b: 0, l: 0 },
          },
        },
        children: [
          kit.part("value-axis", { side: "bottom", at: 0, baseline: "default", baselineSpan: [0, 100], ticks: [] }),
          ...at.map((position, index) =>
            kit.part(
              "tick",
              {
                name: `Tick ${position}`,
                text: labels[index],
                side: "bottom",
                spacing: "close",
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
