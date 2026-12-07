import type { Kit } from "../../parts/define-part.js"
import type { Case, PartSample } from "./sample.js"

export function flowArrowSpecimens(kit: Kit): readonly PartSample[] {
  const room = kit.number("{space.200}")
  const cases: readonly (Case & { readonly label: string })[] = [
    ...["default", "emphasised", "muted"].map((emphasis) => ({ emphasis, label: "Hands off to" })),
    { hard: "Long text", label: "Route after the\nreview closes" },
    { hard: "Empty text", label: "" },
    { hard: "Number text", label: "1,248.75" },
  ]
  return cases.map(({ hard, label, emphasis = "default" }) => {
    const empty = label === ""
    const route = empty ? "elbow" : "straight"
    const props = { from: "Source", to: "Target", route, label, emphasis }
    const node = kit.part("flow-arrow", props)
    if (empty) return { hard, props, node, empty }
    const text = { ...(node.props?.text as object), padding: { t: 0, r: room, b: 0, l: room } }
    return { hard, props, node: { ...node, props: { ...node.props, text } }, empty }
  })
}
