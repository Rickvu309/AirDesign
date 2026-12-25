import { type Doom, type Landed, type Node, type NodeId, slideOf } from "../model/index.js"

type Working = {
  readonly nodes: ReadonlyMap<NodeId, Node>
  readonly children: ReadonlyMap<NodeId, readonly NodeId[]>
  readonly ownRevs: ReadonlySet<NodeId>
}

export function lastSlide(work: Working, doom: Doom, landed: Landed): NodeId | undefined {
  const now = { ...doom, nodes: work.nodes }
  for (const each of [...landed.writes].reverse()) {
    const slide = slideOf(now, each.node)
    if (slide !== undefined) return slide
  }
  return undefined
}

export function changedSlides(work: Working, before: Doom, previous: readonly NodeId[] = []) {
  if (work.ownRevs.size === 0) return previous
  const after = { ...before, nodes: work.nodes, children: work.children }
  const slides = new Set(previous)
  for (const node of work.ownRevs) {
    const source = slideOf(before, node)
    const destination = slideOf(after, node)
    if (source !== undefined) slides.add(source)
    if (destination !== undefined) slides.add(destination)
  }
  return [...slides]
}
