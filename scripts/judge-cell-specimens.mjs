const widths = [300, 340, 560]

export function cellSpecimens(kit) {
  const text = "Enterprise"
  const cases = [
    ...["default", "emphasised", "muted"].map((emphasis) => ({ emphasis, text })),
    { hard: "Long text", text: "Delivery exceptions that prevent a booked slot" },
    { hard: "Empty text", text: "" },
    { hard: "Number text", text: "1,248.75" },
  ]
  return cases.flatMap(({ hard, text, emphasis = "default" }) =>
    widths.map((w, column) => {
      const props = { emphasis, text }
      const node = {
        type: "frame",
        name: "Column",
        props: {
          box: { x: 0, y: 0, w, h: 0, rotation: 0, flipH: false, flipV: false },
          sizing: { w: "fixed", h: "hug" },
          layout: { mode: "column", gap: 0, align: "top-left", padding: { t: 0, r: 0, b: 0, l: 0 } },
        },
        children: [kit.part("cell", { ...props, name: "Entry", role: "body" })],
      }
      return { hard, props, node, column, empty: hard === "Empty text" }
    }),
  )
}
