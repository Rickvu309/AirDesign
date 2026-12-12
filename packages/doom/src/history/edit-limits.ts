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

type Lookup<V> = Pick<ReadonlyMap<NodeId, V>, "get">

function depthsIn(nodes: Lookup<Node>): (id: NodeId) => number {
  const known = new Map<NodeId, number>()
  return (id) => {
    const chain = new Set<NodeId>()
    let base = 0
    for (let at = nodes.get(id); at !== undefined;) {
      const seen = known.get(at.id)
      if (seen !== undefined) {
        base = seen
        break
      }
      if (at.type === "slide") break
      if (chain.has(at.id)) {
        base = Number.NEGATIVE_INFINITY
        break
      }
      chain.add(at.id)
      const parent = parentOf(at)?.id
      at = parent == null ? undefined : nodes.get(parent)
      if (at === undefined) base = Number.NEGATIVE_INFINITY
    }
    for (const each of [...chain].reverse()) known.set(each, (base += 1))
    return Math.max(0, known.get(id) ?? base)
  }
}

function heldBelow(children: Lookup<readonly NodeId[]>, id: NodeId, most: number): number {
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

function landedTree(doom: Doom, writes: readonly Write[], kept: ReadonlySet<NodeId>) {
  const moved = new Map<NodeId, Node>()
  for (const { node, prop, value } of writes) {
    const held = moved.get(node) ?? doom.nodes.get(node)
    if (prop === "type" && held === undefined) moved.set(node, { id: node, type: value } as Node)
    if (prop === "parent" && held !== undefined && !kept.has(node))
      moved.set(node, { id: node, type: held.type, parent: value } as Node)
  }
  const into = new Map<NodeId, NodeId[]>()
  for (const node of moved.values()) {
    const parent = parentOf(node)?.id
    if (parent == null) continue
    const list = into.get(parent) ?? []
    list.push(node.id)
    into.set(parent, list)
  }
  return {
    nodes: { get: (id: NodeId) => moved.get(id) ?? doom.nodes.get(id) },
    children: {
      get: (id: NodeId) => [
        ...(doom.children.get(id) ?? []).filter((child) => !moved.has(child)),
        ...(into.get(id) ?? []),
      ],
    },
  }
}

export function nestedPastLimit(doom: Doom, writes: readonly Write[], kept: ReadonlySet<NodeId>): Refusal | undefined {
  const { nodes, children } = landedTree(doom, writes, kept)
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
