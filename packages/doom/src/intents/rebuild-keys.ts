import type { Node, NodeId } from "../model/index.js"

type Keys = ReadonlyMap<string, Node>

const byNode = (keys: Keys): ReadonlyMap<NodeId, string> => new Map([...keys].map(([key, node]) => [node.id, key]))

export function standsForAnother(
  base: Keys,
  next: Keys,
  rename: (name: string) => string,
): (was: Node, wanted: Node) => boolean {
  const [baseKeys, nextKeys] = [byNode(base), byNode(next)]
  return (was, wanted) => {
    const [old, now] = [baseKeys.get(was.id), nextKeys.get(wanted.id)]
    return old !== undefined && now !== undefined && old !== now && rename(old) !== now
  }
}
