import * as doom from "@airdesign/doom"

export type LayerPairs = readonly (readonly [string, string])[]

type Named = readonly (readonly [string, doom.NodeId])[]

const nameOf = (node: doom.Node) => {
  const name = doom.propOf(node, "name")
  return typeof name === "string" && name !== "" ? name : undefined
}

const named = (nodes: readonly doom.Node[]): Named =>
  nodes.flatMap((node) => {
    const name = nameOf(node)
    return name === undefined ? [] : [[name, node.id] as const]
  })

const figureOf = (view: doom.Doom, id: doom.NodeId) => {
  const origin = doom.propOf(view.nodes.get(id), "origin")
  return origin?.block === "figure" ? origin.props : undefined
}

const leavesOf = (view: doom.Doom, id: doom.NodeId) =>
  named(doom.descendantsOf(view, id).filter((node) => doom.childrenOf(view, node.id).length === 0))

function paired(from: Named, to: Named): [doom.NodeId, doom.NodeId][] {
  const next = new Map<string, doom.NodeId[]>()
  for (const [name, id] of to) next.set(name, [...(next.get(name) ?? []), id])
  const used = new Map<string, number>()
  return from.flatMap(([name, id]) => {
    const at = used.get(name) ?? 0
    used.set(name, at + 1)
    const match = next.get(name)?.[at]
    return match === undefined ? [] : [[id, match] as [doom.NodeId, doom.NodeId]]
  })
}

export function morphPairs(view: doom.Doom, from: doom.NodeId | undefined, to: doom.NodeId | undefined): LayerPairs {
  if (from === undefined || to === undefined) return []
  return paired(named(doom.childrenOf(view, from)), named(doom.childrenOf(view, to))).flatMap(([left, right]) => {
    const before = figureOf(view, left)
    const after = figureOf(view, right)
    if (before === undefined || after === undefined) return [[left, right] as const]
    const studio = before.studio
    if (
      typeof studio === "object" &&
      studio !== null &&
      Object.keys(studio).length > 0 &&
      ["studio", "parts", "groups"].every((key) => doom.sameValue(before[key], after[key])) &&
      ["camera", "pose", "highlight", "pins"].some((key) => !doom.sameValue(before[key], after[key]))
    )
      return []
    return paired(leavesOf(view, left), leavesOf(view, right))
  })
}
