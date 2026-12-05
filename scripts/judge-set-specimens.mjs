export function setSpecimens(kit) {
  const cases = [
    { text: "Vans" },
    { text: "Vans", emphasis: "emphasised" },
    { text: "Vans", emphasis: "muted" },
    { hard: "Long text", text: "Vans", detail: "Electric vehicles leased to regional delivery fleets" },
    { hard: "Empty text" },
    { hard: "Number text", text: "1,248.75" },
  ]
  return cases.flatMap(({ hard, text, detail, emphasis = "default" }) =>
    [88, 108, 126].map((diameter, column) => {
      const props = { emphasis }
      const children = text
        ? [
            kit.part("label", {
              text,
              size: "caption",
              weight: "bold",
              fit: "hug",
              figures: hard === "Number text" ? "tabular" : "default",
              emphasis: emphasis === "muted" ? "muted" : "default",
            }),
          ]
        : []
      const circle = kit.part("set", props, {
        box: { x: 0, y: 0, w: diameter, h: diameter, rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "fixed" },
        layout: { mode: "row", gap: 0, padding: { t: 0, r: 0, b: 0, l: 0 }, align: "center-center" },
        children,
      })
      const node = detail
        ? {
            type: "frame",
            name: "Labelled set",
            props: {
              sizing: { w: "hug", h: "hug" },
              layout: { mode: "row", gap: 16, padding: { t: 0, r: 0, b: 0, l: 0 }, align: "center-center" },
            },
            children: [
              circle,
              kit.part(
                "label",
                { text: detail, size: "caption" },
                {
                  box: { x: 0, y: 0, w: 216, h: 0, rotation: 0, flipH: false, flipV: false },
                  sizing: { w: "fixed", h: "hug" },
                },
              ),
            ],
          }
        : circle
      return { hard, props, node, column, empty: text === undefined }
    }),
  )
}
