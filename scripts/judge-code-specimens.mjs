const emphases = ["default", "emphasised", "muted"]

export function codeMarkSpecimens(kit) {
  const make = (props, hard) => ({ props, hard, node: kit.part("code-mark", props) })
  const inline = { before: "Sort jobs in ", code: "queue.js", after: "." }
  return [
    ...emphases.map((emphasis) => make({ ...inline, emphasis })),
    make({ before: "Replace ", code: "FILESYSTEM_TYPE", after: " with a type such as squashfs." }, "Long text"),
    make({ treatment: "line", line: "" }, "Empty text"),
    make({ code: "1,248.75" }, "Number text"),
  ]
}

export function codeSnippetSpecimens(kit) {
  const rows = [
    ...emphases.map((emphasis) => ({
      emphasis,
      code: "jobs = ready();\nreturn sort(jobs);",
      highlight: emphasis === "emphasised" ? 2 : null,
    })),
    {
      hard: "Long text",
      code: "eta = 3\nship(eta)",
      noteLine: 1,
      note: "Delivery time is measured in business days.",
    },
    { hard: "Empty text", code: "jobs = ready();\n", empty: true },
    { hard: "Number text", code: "1248.75" },
  ]
  return rows.flatMap(({ hard, empty, ...props }) =>
    ["compact", "regular", "regular"].map((density, column) => {
      const snippet = { ...props, density }
      const listing = kit.part("code-snippet", snippet)
      const node = kit.part("panel", { name: "Listing", title: "", density: "compact" }, { children: [listing] })
      if (props.noteLine !== undefined) {
        const row = listing.children[props.noteLine - 1]
        const [gutter] = row.children
        row.props.layout.gap = "{part.code-snippet.gap}"
        gutter.props.text.alignV = "top"
        node.props.layout.padding.t = "{part.panel.inset}"
        node.props.layout.padding.b = "{part.panel.inset}"
      }
      return { props: snippet, hard, empty, column, node }
    }),
  )
}
