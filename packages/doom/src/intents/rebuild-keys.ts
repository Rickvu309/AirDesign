import { type ByKind, type Cell, type Node, type NodeId, keptByHand } from "../model/index.js"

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

const writtenWhole: ByKind<boolean, "field"> = {
  link: true,
  binding: true,
  type: false,
  parent: false,
  mark: false,
  value: false,
  definition: false,
  film: false,
  theme: false,
  whole: false,
}

export const writtenAsCell = (cell: Cell): boolean =>
  cell.kind === "field" ? keptByHand(cell.prop, false) : writtenWhole[cell.kind]
