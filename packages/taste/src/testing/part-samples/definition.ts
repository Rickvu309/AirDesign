import type { Kit } from "../../parts/define-part.js"
import type { Case, PartSample, SampleNode } from "./sample.js"

type DefinitionProps = Case & {
  readonly spelled: string
  readonly term?: string
  readonly meaning: string
  readonly presentation?: string
}

function specimen(kit: Kit, partProps: DefinitionProps): SampleNode {
  const node = kit.part("definition", partProps)
  if (partProps.presentation === "table-cell") return node
  const term = kit.part("label", {
    name: "Definition term",
    text: partProps.term,
    size: "heading-compact",
    emphasis: partProps.emphasis ?? "default",
    lastWords: "together",
  })
  const [title, body] = node.children as readonly [SampleNode, SampleNode]
  const meaning = kit.part("label", {
    name: body.name,
    text: partProps.meaning,
    size: "body2",
    emphasis: partProps.emphasis === "muted" ? "muted" : "default",
  })
  return {
    ...node,
    props: { ...node.props, layout: { ...(node.props?.layout as object), gap: "{space.100}" } },
    children: [
      partProps.spelled === "" ? term : { ...title, children: [term, ...(title.children ?? []).slice(1)] },
      meaning,
    ],
  }
}

export function definitionSpecimens(kit: Kit): readonly PartSample[] {
  const cases: readonly (Omit<DefinitionProps, "spelled"> & { readonly spelled?: string })[] = [
    { term: "ETA", spelled: "Estimated time of arrival", meaning: "When a truck is due." },
    { term: "Cutoff time", meaning: "Dispatch deadline.", emphasis: "emphasised" },
    { term: "Grace period", meaning: "Extra arrival time.", emphasis: "muted" },
    {
      hard: "Long text",
      term: "Delivery exception",
      meaning: "An event outside the carrier’s control that delays delivery.",
    },
    { hard: "Empty text", presentation: "table-cell", meaning: "" },
    { hard: "Number text", term: "1,248.75", meaning: "Monthly site spend." },
  ]
  return cases.map(({ hard, ...text }) => {
    const props = { spelled: "", ...text }
    return { hard, props, node: specimen(kit, props), empty: props.meaning === "" }
  })
}
