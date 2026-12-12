import { limits } from "../model/index.js"
import type { NodeId } from "../model/index.js"
import { type Refusal, refuse } from "../model/index.js"
import type { Doom, Node, Text, Write } from "../model/index.js"
import type { Counts } from "./edit-counts.js"
import { parentOf, propOf } from "../model/index.js"

export function overLimit(delta: Counts, counts: () => Counts): Refusal | undefined {
  if (delta.elements <= 0 && delta.slides <= 0) return undefined
  const was = counts()
  if (delta.elements > 0 && was.elements + delta.elements > limits.elements) return refuse("limit")
  if (delta.slides > 0 && was.slides + delta.slides > limits.slides) return refuse("limit")
  return undefined
}

function grownPast(code: "text-paragraphs" | "text-spans", has: number, had: number, max: number) {
  return has > max && has > had ? { code, max, has } : undefined
}

export function textGrownPast(node: NodeId, was: Text | undefined, now: Text): Refusal | undefined {
  const expect =
    grownPast("text-paragraphs", now.paras.length, was?.paras.length ?? 0, limits.paragraphs) ??
    grownPast("text-spans", now.spans.length, was?.spans.length ?? 0, limits.spans)
  return expect === undefined ? undefined : { ...refuse("limit", node, "text"), expect }
}

export function textPastLimit(
  nodes: ReadonlyMap<NodeId, Node>,
  doom: Doom,
  writes: readonly Write[],
): Refusal | undefined {
  for (const { node, prop } of writes) {
    if (prop !== "text") continue
    const now = propOf(nodes.get(node), "text")
    if (now === undefined) continue
    const refused = textGrownPast(node, propOf(doom.nodes.get(node), "text"), now)
    if (refused !== undefined) return refused
  }
  return undefined
}

function depthsIn(nodes: ReadonlyMap<NodeId, Node>): (id: NodeId) => number {
  const known = new Map<NodeId, number>()
  return (id) => {
    const chain: NodeId[] = []
    let base = 0
    for (let at = nodes.get(id); at !== undefined && chain.length <= nodes.size;) {
      const seen = known.get(at.id)
      if (seen !== undefined) {
        base = seen
        break
      }
      if (at.type === "slide") break
      chain.push(at.id)
      const parent = parentOf(at)?.id
      at = parent == null ? undefined : nodes.get(parent)
      if (at === undefined) base = Number.NEGATIVE_INFINITY
    }
    for (let at = chain.length - 1; at >= 0; at -= 1) known.set(chain[at]!, (base += 1))
    return Math.max(0, known.get(id) ?? base)
  }
}

function heldBelow(children: ReadonlyMap<NodeId, readonly NodeId[]>, id: NodeId, most: number): number {
  let level = [id]
  let below = 0
  const seen = new Set<NodeId>(level)
  while (below <= most) {
    const next = level.flatMap((each) => (children.get(each) ?? []).filter((child) => !seen.has(child)))
    if (next.length === 0) return below
    for (const child of next) seen.add(child)
    level = next
    below += 1
  }
  return below
}

export function nestedPastLimit(
  nodes: ReadonlyMap<NodeId, Node>,
  children: ReadonlyMap<NodeId, readonly NodeId[]>,
  doom: Doom,
  writes: readonly Write[],
): Refusal | undefined {
  const depthNow = depthsIn(nodes)
  const depthWas = depthsIn(doom.nodes)
  for (const { node, prop } of writes) {
    if (prop !== "parent") continue
    const now = depthNow(node)
    if (now <= depthWas(node) || now + heldBelow(children, node, limits.depth - now) <= limits.depth) continue
    const has = now + heldBelow(children, node, Number.POSITIVE_INFINITY)
    return { ...refuse("limit", node, "parent"), expect: { code: "layer-depth", max: limits.depth, has } }
  }
  return undefined
}
