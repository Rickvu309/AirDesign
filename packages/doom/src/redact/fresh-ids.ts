import type { Node, Write } from "../model/index.js"
import type { Geometry } from "../model/index.js"
import { type NodeId, readNodeId } from "../model/index.js"
import type { Draw } from "./placeholder-words.js"
import type { Text } from "../model/index.js"

const idAlphabet = "abcdefghijklmnopqrstuvwxyz0123456789"

export function freshIds(
  writes: readonly Write[],
  nodes: readonly Node[],
  draw: Draw,
): { readonly writes: readonly Write[]; readonly ids: ReadonlyMap<NodeId, NodeId> } {
  const prefix = `t${Array.from({ length: 11 }, () => idAlphabet[Math.floor(draw() * idAlphabet.length)]!).join("")}`
  const ids = new Map(nodes.map((node, at) => [node.id, `${prefix}:${String(at + 1)}` as NodeId] as const))
  const id = (old: NodeId): NodeId => ids.get(old) ?? old
  const linked = (link: string): string => {
    const target = readNodeId(link)
    return target === undefined ? link : id(target)
  }
  const value = (write: Write): unknown => {
    const given = write.value as never
    if (write.prop === "parent" && given !== null) return { ...(given as object), id: id((given as { id: NodeId }).id) }
    if (write.prop === "link") return linked(given)
    if (write.prop === "text") {
      const text = given as Text
      return {
        ...text,
        spans: text.spans.map((span) => (span.link === undefined ? span : { ...span, link: linked(span.link) })),
      }
    }
    if (write.prop === "geometry" && (given as Geometry).kind === "line") {
      const line = given as Extract<Geometry, { kind: "line" }>
      const end = (at: typeof line.start) => ("node" in at ? { ...at, node: id(at.node) } : at)
      return { ...line, start: end(line.start), end: end(line.end) }
    }
    return given
  }
  return { writes: writes.map((write) => ({ ...write, node: id(write.node), value: value(write) }) as Write), ids }
}
