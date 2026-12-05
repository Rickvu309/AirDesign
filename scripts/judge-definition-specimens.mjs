function specimen(kit, props) {
  const node = kit.part("definition", props)
  if (props.presentation === "table-cell") return node
  const term = kit.part("label", {
    name: "Definition term",
    text: props.term,
    size: "heading-compact",
    emphasis: props.emphasis ?? "default",
    lastWords: "together",
  })
  const [title, ...body] = node.children
  return {
    ...node,
    props: { ...node.props, layout: { ...node.props.layout, gap: "{space.300}" } },
    children: [props.spelled === "" ? term : { ...title, children: [term, ...title.children.slice(1)] }, ...body],
  }
}

export function definitionSpecimens(kit) {
  const cases = [
    { term: "ETA", spelled: "Estimated time of arrival", meaning: "When a truck is due." },
    { term: "Cutoff time", meaning: "Dispatch deadline.", emphasis: "emphasised" },
    { term: "Grace period", meaning: "Extra arrival time.", emphasis: "muted" },
    {
      hard: "Long text",
      presentation: "table-cell",
      meaning: "An event that prevents a carrier from completing a delivery in its agreed booking window.",
    },
    { hard: "Empty text", presentation: "table-cell", meaning: "" },
    { hard: "Number text", term: "1,248.75", meaning: "Monthly site spend." },
  ]
  return cases.map(({ hard, ...text }) => {
    const props = { spelled: "", ...text }
    return { hard, props, node: specimen(kit, props), empty: props.meaning === "" }
  })
}
