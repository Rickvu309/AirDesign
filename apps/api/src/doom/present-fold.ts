import * as doom from "@airdesign/doom"

const shown = (node: doom.Node): boolean =>
  doom.propOf(node, "hidden") !== true && (node.type !== "slide" || doom.propOf(node, "skipped") !== true)

type Unpainted = { notes?: unknown; skipped?: unknown; origin?: unknown; definitions?: unknown }

function painted(node: doom.Node): doom.Node {
  const {
    notes: _notes,
    skipped: _skipped,
    origin: _origin,
    definitions: _definitions,
    ...kept
  } = node as doom.Node & Unpainted
  return kept as doom.Node
}

export function presentFold(source: doom.Doom): doom.Doom | undefined {
  const deck = [...source.nodes.values()].find((node) => node.type === "deck")
  if (deck === undefined) return undefined
  const nodes = new Map<doom.NodeId, doom.Node>([[deck.id, painted(deck)]])
  const children = new Map<doom.NodeId, doom.NodeId[]>()
  const walk = (parent: doom.NodeId) => {
    const kept = doom.childrenOf(source, parent).filter(shown)
    if (kept.length > 0)
      children.set(
        parent,
        kept.map((child) => child.id),
      )
    for (const child of kept) {
      nodes.set(child.id, painted(child))
      walk(child.id)
    }
  }
  walk(deck.id)
  return { rev: source.rev, nodes, children, revs: new Map(), onces: new Map(), runs: new Map() }
}
