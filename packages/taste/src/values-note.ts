import { type Doom, descendantsOf, type NodeId, propOf } from "@airdesign/doom"

import { valuesLeftOut } from "./families/charts/index.js"

export function valuesNote(fold: Doom, node: NodeId): string | undefined {
  const origin = propOf(fold.nodes.get(node), "origin")
  const props = origin?.props as
    | { readonly values?: unknown; readonly series?: unknown; readonly focus?: unknown }
    | undefined
  if (origin?.block !== "line" || props === undefined || (props.values !== "all" && props.values !== "key"))
    return undefined
  const series = Array.isArray(props.series) ? (props.series as readonly (readonly [string, unknown])[]) : []
  const lead = typeof props.focus === "string" ? props.focus : series[0]?.[0]
  const only = props.values === "key" && lead !== "" ? lead : undefined
  const left = valuesLeftOut(
    fold,
    descendantsOf(fold, node).map(({ id }) => id),
    props.series,
    only,
    props.values === "key",
  )
  if (left === undefined) return undefined
  return `(values: ${String(left.shown)} of ${String(left.asked)} printed; the rest would sit on a line or touch a label, so it kept the first, highest and lowest first; a wider or taller box prints more)`
}
