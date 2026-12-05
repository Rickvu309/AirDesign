const cases = [
  { emphasis: "default" },
  { emphasis: "emphasised" },
  { emphasis: "muted" },
  { hard: "Long text", owner: "Supplier contracts and procurement" },
  { hard: "Empty text", owner: "Operations", empty: true },
  { hard: "Number text", owner: "2027" },
]

export function swimlaneSpecimens(kit) {
  const step = (text) => kit.part("node", { name: text, text, size: "detail", inset: "compact", weight: "regular" })
  return ["regular", "regular", "wide"].flatMap((band, column) =>
    cases.map(({ emphasis = "default", hard, owner = "Store team", empty }) => ({
      column,
      hard,
      empty,
      props: { emphasis },
      node: kit.part(
        "swimlane",
        { name: owner, owner, band, emphasis },
        { children: empty ? [] : [step("Train crews"), step("Run pilot")] },
      ),
    })),
  )
}
