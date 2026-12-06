const sizes = ["compact", "regular", "body"]

export function ruleSpecimens(kit) {
  const cases = [
    ...["default", "emphasised", "muted"].map((emphasis) => ({ emphasis, text: "Delivery performance" })),
    { hard: "Long text", text: "Orders delivered on the promised day" },
    { hard: "Empty text", text: "" },
    { hard: "Number text", text: "1,248.75" },
  ]
  return cases.flatMap(({ hard, text, emphasis = "default" }) =>
    sizes.map((size, column) => {
      const props = { emphasis }
      const empty = text === ""
      const node = kit.part("rule", props, {
        sizing: empty ? { w: "fill", h: "hug" } : { w: "fill", h: "hug", minH: 36 },
        layout: { mode: "column", gap: 0, padding: { t: 14, r: 0, b: 0, l: 0 }, align: "top-left" },
        children: empty ? [] : [kit.part("caption", { text, size, emphasis, ink: "inherit" })],
      })
      return { hard, props, node, column, empty }
    }),
  )
}
