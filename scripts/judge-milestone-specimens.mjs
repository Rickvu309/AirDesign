export function milestoneSpecimens(kit) {
  const regular = kit.number("{part.milestone.size}")
  const large = kit.number("{part.milestone.large}")
  const thickness = kit.number("{part.track.thickness}")
  const width = 320
  const railAt = (diameter) => 34 + regular / 2 - diameter / 2
  const at = (x, y, w, h, height = "fixed") => ({
    absolute: true,
    box: { x, y, w, h, rotation: 0, flipH: false, flipV: false },
    sizing: { w: "fixed", h: height },
  })
  const cases = [
    ...["default", "emphasised", "muted"].map((emphasis) => ({ emphasis })),
    { hard: "Long text", text: "Warehouse receives its first inbound delivery" },
    { hard: "Empty text", text: "" },
    { hard: "Number text", text: "1,248.75" },
  ]
  return cases.flatMap(({ hard, text, emphasis = "default" }) =>
    [Math.round(regular * 0.7), regular, large].map((diameter, column) => {
      const railY = column === 2 ? railAt(diameter) : 34
      const marker = (name, state, shape, x) =>
        kit.part(
          "milestone",
          { name, state, shape, emphasis, size: column === 2 ? "large" : "small" },
          at(x - diameter / 2, railY - diameter / 2, diameter, diameter),
        )
      const label = (text, x, w) =>
        kit.part("label", { name: text, text, size: "caption", align: "center", emphasis }, at(x, 60, w, 0, "hug"))
      const edgeGap = 32
      const groupGap = 44
      const doneDot = 40
      const doneDiamond = doneDot + diameter + edgeGap
      const plannedDot = doneDiamond + diameter + groupGap
      const plannedDiamond = plannedDot + diameter + edgeGap
      const under = (word, centre, w) => label(word, centre - w / 2, w)
      const spread = column === 2
      const examples =
        hard === undefined
          ? [
              marker("Done dot", "done", "dot", spread ? doneDot : 56),
              marker("Done diamond", "done", "diamond", spread ? doneDiamond : 104),
              marker("Planned dot", "planned", "dot", spread ? plannedDot : 216),
              marker("Planned diamond", "planned", "diamond", spread ? plannedDiamond : 264),
              spread ? under("Done", doneDot, 72) : label("Done", 0, width / 2),
              spread ? under("Planned", plannedDot, 96) : label("Planned", width / 2, width / 2),
            ]
          : [marker("Milestone", "planned", "dot", width / 2), ...(text === "" ? [] : [label(text, 0, width)])]
      return {
        props: { emphasis },
        hard,
        column,
        empty: text === "",
        node: {
          type: "frame",
          name: "Milestones on a rail",
          props: { ...at(0, 0, width, 126), absolute: false },
          children: [
            kit.part("track", { name: "Rail" }, at(16, railY - thickness / 2, width - 32, thickness)),
            ...examples,
          ],
        },
      }
    }),
  )
}
