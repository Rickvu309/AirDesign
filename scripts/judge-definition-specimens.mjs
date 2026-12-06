function specimen(kit, props) {
  const { meaningOnly = false, ...partProps } = props
  const node = kit.part("definition", partProps)
  if (partProps.presentation === "table-cell") return node
  if (meaningOnly) {
    const meaning = node.children.find((child) => child.name.endsWith(" meaning"))
    if (!meaning) throw new Error("definition specimen: the long text case has no meaning")
    return meaning
  }
  const term = kit.part("label", {
    name: "Definition term",
    text: partProps.term,
    size: "heading-compact",
    emphasis: partProps.emphasis ?? "default",
    lastWords: "together",
  })
  const [title, ...body] = node.children
  return {
    ...node,
    props: { ...node.props, layout: { ...node.props.layout, gap: "{space.300}" } },
    children: [partProps.spelled === "" ? term : { ...title, children: [term, ...title.children.slice(1)] }, ...body],
  }
}

export function definitionSpecimens(kit) {
  const cases = [
    { term: "ETA", spelled: "Estimated time of arrival", meaning: "When a truck is due." },
    { term: "Cutoff time", meaning: "Dispatch deadline.", emphasis: "emphasised" },
    { term: "Grace period", meaning: "Extra arrival time.", emphasis: "muted" },
    {
      hard: "Long text",
      meaningOnly: true,
      meaning: "An event outside the carrier's control.",
    },
    { hard: "Empty text", presentation: "table-cell", meaning: "" },
    { hard: "Number text", term: "1,248.75", meaning: "Monthly site spend." },
  ]
  return cases.map(({ hard, ...text }) => {
    const props = { spelled: "", ...text }
    return { hard, props, node: specimen(kit, props), empty: props.meaning === "" }
  })
}
