import { limits } from "../model/index.js"
import type { NodeId } from "../model/index.js"
import { type Refusal, refuse } from "../model/index.js"
import type { Doom, Node, Write } from "../model/index.js"
import type { Counts } from "./edit-counts.js"
import { propOf } from "../model/index.js"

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

export function textPastLimit(
  nodes: ReadonlyMap<NodeId, Node>,
  doom: Doom,
  writes: readonly Write[],
): Refusal | undefined {
  for (const { node, prop } of writes) {
    if (prop !== "text") continue
    const now = propOf(nodes.get(node), "text")
    if (now === undefined) continue
    const was = propOf(doom.nodes.get(node), "text")
    const expect =
      grownPast("text-paragraphs", now.paras.length, was?.paras.length ?? 0, limits.paragraphs) ??
      grownPast("text-spans", now.spans.length, was?.spans.length ?? 0, limits.spans)
    if (expect !== undefined) return { ...refuse("limit", node, "text"), expect }
  }
  return undefined
}
