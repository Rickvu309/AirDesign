const cases = [
  ...["default", "emphasised", "muted"].map((emphasis) => ({ emphasis, text: "Segment" })),
  { hard: "Long text", text: "Delivery exceptions this week" },
  { hard: "Empty text", text: "" },
  { hard: "Number text", text: "1,248.75" },
]

const entry = (kit, name, text, align, emphasis) =>
  kit.part(
    "cell",
    { name, text, role: "head", align, emphasis },
    { sizing: { w: align === "end" ? "hug" : "fill", h: "hug" } },
  )

export function headerRowSpecimens(kit) {
  return cases.map(({ hard, text, emphasis = "default" }) => {
    const numeric = hard === "Number text"
    const props = { emphasis, text }
    const node = kit.part(
      "header-row",
      { emphasis },
      {
        sizing: { w: "fill", h: "hug" },
        layout: {
          mode: "grid",
          columns: [{ fr: 1 }, "hug"],
          rows: ["hug"],
          gap: "{space.300}",
          padding: { t: "{space.100}", r: 0, b: "{space.150}", l: 0 },
        },
        children: [
          entry(kit, "Entry", numeric ? "Revenue" : text, "start", emphasis),
          entry(kit, "Second entry", numeric ? text : "Region", "end", emphasis),
        ],
      },
    )
    return { hard, props, node, empty: hard === "Empty text" }
  })
}
