import { type Doom, type Node, type NodeId, descendantsOf, parentOf, propOf } from "../model/index.js"
import { layoutOf, modes } from "./layout-node.js"

export type Reach = { readonly kept: ReadonlySet<NodeId>; readonly open: ReadonlySet<NodeId> }

function opens(node: Node): boolean {
  if (layoutOf(node).mode !== "none") return false
  if (node.type === "slide") return true
  const mode = modes(node)
  return node.type === "frame" && mode.w === "fixed" && mode.h === "fixed"
}

function unitOf(doom: Doom, id: NodeId): NodeId | undefined {
  let at: Node | undefined = doom.nodes.get(id)
  if (at === undefined || at.type === "slide") return undefined
  for (let hops = 0; hops <= doom.nodes.size; hops += 1) {
    const parent: NodeId | undefined = parentOf(at)?.id
    const above: Node | undefined = parent == null ? undefined : doom.nodes.get(parent)
    if (above === undefined) return undefined
    if (opens(above)) return at.id
    if (above.type === "slide") return above.id
    at = above
  }
  return undefined
}

function linesIn(doom: Doom, unit: NodeId): readonly NodeId[] {
  const own = doom.nodes.get(unit)
  return [...(own === undefined ? [] : [own]), ...descendantsOf(doom, unit)].flatMap((node) => {
    const line = propOf(node, "geometry")
    if (line?.kind !== "line") return []
    return [line.start, line.end].flatMap((end) => ("node" in end ? [end.node] : []))
  })
}

export function endsReached(doom: Doom, slide: NodeId, ids: readonly NodeId[]): ReadonlySet<NodeId> {
  const units = new Set<NodeId>()
  const queue = ids.flatMap((id) => unitOn(doom, slide, id) ?? [])
  for (let at = 0; at < queue.length; at += 1) {
    const unit = queue[at]!
    if (units.has(unit)) continue
    units.add(unit)
    for (const end of linesIn(doom, unit)) {
      const reached = unitOn(doom, slide, end)
      if (reached !== undefined) queue.push(reached)
    }
  }
  return units
}

export function unitOn(doom: Doom, slide: NodeId, id: NodeId): NodeId | undefined {
  const unit = unitOf(doom, id)
  return unit !== undefined && onSlide(doom, unit, slide) ? unit : undefined
}

export function unitsAround(doom: Doom, slide: NodeId, id: NodeId): readonly NodeId[] {
  const units: NodeId[] = []
  for (let unit = unitOn(doom, slide, id); unit !== undefined && unit !== slide;) {
    units.push(unit)
    const parent = parentOf(doom.nodes.get(unit))?.id
    unit = parent == null || parent === slide ? undefined : unitOn(doom, slide, parent)
  }
  return units
}

function onSlide(doom: Doom, id: NodeId, slide: NodeId): boolean {
  if (id === slide) return true
  let at = doom.nodes.get(id)
  for (let hops = 0; at !== undefined && hops <= doom.nodes.size; hops += 1) {
    const parent = parentOf(at)?.id
    if (parent === slide) return true
    at = parent == null ? undefined : doom.nodes.get(parent)
  }
  return false
}

export function reachOf(doom: Doom, units: ReadonlySet<NodeId>): Reach {
  const above = (id: NodeId): NodeId[] => {
    const chain: NodeId[] = []
    let at = doom.nodes.get(id)
    for (let hops = 0; at !== undefined && hops <= doom.nodes.size; hops += 1) {
      const parent = parentOf(at)?.id
      if (parent == null) break
      chain.push(parent)
      at = doom.nodes.get(parent)
    }
    return chain
  }
  const kept = new Set<NodeId>()
  const open = new Set<NodeId>()
  for (const unit of units) {
    const chain = above(unit)
    if (chain.some((id) => units.has(id))) continue
    kept.add(unit)
    for (const id of chain) {
      kept.add(id)
      const node = doom.nodes.get(id)
      if (node !== undefined && opens(node)) open.add(id)
    }
  }
  return { kept, open }
}
