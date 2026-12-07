import type { Kit } from "../../parts/define-part.js"
import type { Case, PartSample } from "./sample.js"

const emphases = ["default", "emphasised", "muted"]

type Editable = {
  readonly props: {
    readonly layout: { gap?: unknown; readonly padding: Record<string, unknown> }
    readonly text: Record<string, unknown>
  }
  readonly children: readonly Editable[]
}

export function codeMarkSpecimens(kit: Kit): readonly PartSample[] {
  const make = (props: Readonly<Record<string, unknown>>, hard?: string) => ({
    props,
    hard,
    node: kit.part("code-mark", props),
  })
  const inline = { before: "Sort jobs in ", code: "queue.js", after: "." }
  return [
    ...emphases.map((emphasis) => make({ ...inline, emphasis })),
    make({ before: "Replace ", code: "FILESYSTEM_TYPE", after: " with a type such as squashfs." }, "Long text"),
    make({ treatment: "line", line: "" }, "Empty text"),
    make({ code: "1,248.75" }, "Number text"),
  ]
}

export function codeSnippetSpecimens(kit: Kit): readonly PartSample[] {
  const rows: readonly (Case & {
    readonly code: string
    readonly highlight?: number | null
    readonly noteLine?: number
    readonly note?: string
    readonly empty?: boolean
  })[] = [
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
        const row = (listing as unknown as Editable).children[props.noteLine - 1]!
        const [gutter] = row.children as [Editable]
        row.props.layout.gap = "{part.code-snippet.gap}"
        gutter.props.text.alignV = "top"
        const panel = node as unknown as Editable
        panel.props.layout.padding.t = "{part.panel.inset}"
        panel.props.layout.padding.b = "{part.panel.inset}"
      }
      return { props: snippet, hard, empty, column, node }
    }),
  )
}
