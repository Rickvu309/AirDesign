import * as doom from "@airdesign/doom"
import { figureTween, type FigureTween } from "@/present/figure-morph"

export type LayerPairs = readonly (readonly [string, string] | readonly [string, string, FigureTween])[]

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

const isFigure = (view: doom.Doom, id: doom.NodeId) => doom.propOf(view.nodes.get(id), "origin")?.block === "figure"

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
  return paired(named(doom.childrenOf(view, from)), named(doom.childrenOf(view, to))).flatMap(([left, right]) =>
    isFigure(view, left) && isFigure(view, right) ? figurePairs(view, left, right) : [[left, right]],
  )
}

function figurePairs(view: doom.Doom, left: doom.NodeId, right: doom.NodeId): LayerPairs {
  const leaves = paired(leavesOf(view, left), leavesOf(view, right))
  const moving = figureTween(view, left, right)
  if (moving === undefined) return leaves
  const [leaving, arriving] = moving.pair
  return [...leaves.filter(([from]) => from !== leaving), [leaving, arriving, moving.tween]]
}
