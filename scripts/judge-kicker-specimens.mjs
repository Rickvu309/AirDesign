export function kickerSpecimens(kit) {
  const cases = [
    ...["default", "emphasised", "muted"].map((emphasis) => ({ text: "Expansion plan", emphasis })),
    { hard: "Long text", text: "Commercial operations and capacity review" },
    { hard: "Empty text", text: "" },
    { hard: "Number text", text: "02" },
  ]
  return cases.flatMap(({ hard, text, emphasis = "default" }) =>
    ["small", "regular", "large"].map((size, column) => {
      const props = { text, emphasis }
      const empty = text === ""
      const node = {
        type: "frame",
        name: "Heading group",
        props: {
          sizing: { w: "fill", h: "hug" },
          layout: {
            mode: "column",
            gap: "{space.100}",
            align: "top-left",
            padding: { t: 0, r: 0, b: 0, l: 0 },
          },
        },
        children: [
          ...(empty ? [] : [kit.part("kicker", props)]),
          kit.part("header", { name: "Headline", text: "Open 40 stores", size }),
        ],
      }
      return { hard, props, node, column, empty }
    }),
  )
}
