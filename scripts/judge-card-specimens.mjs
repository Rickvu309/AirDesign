const cases = [
  { emphasis: "default", label: "On-time delivery", figure: "94%", note: "Up 3 points on Q3" },
  { emphasis: "emphasised", label: "On-time delivery", figure: "94%", note: "Up 3 points on Q3" },
  {
    hard: "Long text",
    label: "Revenue grew across all regions in the second half",
    figure: "1,248,750,001.75",
  },
  { hard: "Empty text", label: "Orders per day" },
  { hard: "Number text", label: "Orders per day", figure: "1,248.75" },
]

export function cardSpecimens(kit) {
  const inset = "{inset.card}"
  return cases.map(({ hard, emphasis = "default", label, figure, note }) => {
    const props = { emphasis, corners: "round" }
    const node = kit.part("card", props, {
      sizing: { w: "fill", h: "hug" },
      layout: {
        mode: "column",
        gap: "{gap.related}",
        padding: { t: inset, r: inset, b: inset, l: inset },
        align: "top-left",
      },
      children: [
        kit.part("label", { text: label, size: "small" }),
        ...(figure ? [kit.part("big-number", { text: figure, size: "small" })] : []),
        ...(note ? [kit.part("caption", { text: note, size: "compact" })] : []),
      ],
    })
    return { hard, props, node, empty: hard === "Empty text" }
  })
}
