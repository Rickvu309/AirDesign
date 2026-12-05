const emphases = ["default", "emphasised", "muted"]
const flat = { t: 0, r: 0, b: 0, l: 0 }

export function codeMarkSpecimens(kit) {
  const make = (props, hard) => ({ props, hard, node: kit.part("code-mark", props) })
  const inline = { before: "In ", code: "queue.js", after: ", sort ready jobs by priority." }
  return [
    ...emphases.map((emphasis) => make({ ...inline, emphasis })),
    make({ before: "Replace ", code: "FILESYSTEM_TYPE", after: " with a type such as squashfs." }, "Long text"),
    {
      props: {},
      hard: "Empty text",
      empty: true,
      node: {
        type: "frame",
        name: "Listing with a blank line",
        props: {
          sizing: { w: "hug", h: "hug" },
          layout: { mode: "column", gap: 0, padding: flat, align: "top-left" },
        },
        children: ["const jobs = ready();", "", "return sort(jobs);"].map((line, index) =>
          kit.part("code-mark", { name: `Line ${index + 1}`, line, treatment: "line", density: "compact" }),
        ),
      },
    },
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
      note: "Delivery time in business days.",
    },
    { hard: "Empty text", code: "jobs = ready();\n\nreturn sort(jobs);", empty: true },
    { hard: "Number text", code: "1248.75", highlight: 1 },
  ]
  return rows.flatMap(({ hard, empty, ...props }) =>
    ["compact", "regular", "regular"].map((density, column) => {
      const snippet = { ...props, density, numbers: props.note ? "hide" : "show" }
      return {
        props: snippet,
        hard,
        empty,
        column,
        node: kit.part(
          "panel",
          { name: "Listing", title: "", density: "compact" },
          { children: [kit.part("code-snippet", snippet)] },
        ),
      }
    }),
  )
}
