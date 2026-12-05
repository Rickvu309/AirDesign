import * as doom from "@airdesign/doom"

const shown = (node: doom.Node): boolean =>
  doom.propOf(node, "hidden") !== true && (node.type !== "slide" || doom.propOf(node, "skipped") !== true)

function painted(node: doom.Node): doom.Node {
  if (node.type !== "slide") return node
  const { notes: _notes, skipped: _skipped, ...kept } = node as doom.Node & { notes?: unknown; skipped?: unknown }
  return kept as doom.Node
}

export function presentFold(source: doom.Doom): doom.Doom | undefined {
  const deck = [...source.nodes.values()].find((node) => node.type === "deck")
  if (deck === undefined) return undefined
  const nodes = new Map<doom.NodeId, doom.Node>([[deck.id, deck]])
  const walk = (parent: doom.NodeId) => {
    for (const child of doom.childrenOf(source, parent)) {
      if (!shown(child)) continue
      nodes.set(child.id, painted(child))
      walk(child.id)
    }
  }
  walk(deck.id)
  return doom.readFold({ rev: source.rev, nodes: Object.fromEntries(nodes), revs: {}, onces: {}, runs: {} })
}
