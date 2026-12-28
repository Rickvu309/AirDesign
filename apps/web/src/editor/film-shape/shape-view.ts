import * as doom from "@airdesign/doom"
import { sameIds } from "@/lib/doom-slice"

type Laid = { readonly parts: readonly unknown[]; readonly nodes: readonly doom.Node[] }

export function shapeView(shape: doom.FilmShape | null): (view: doom.Doom) => doom.Doom {
  if (shape === null) return (view) => view
  const laid = new Map<doom.NodeId, Laid>()
  let last: { readonly of: doom.Doom; readonly seen: doom.Doom } | null = null
  return (view) => {
    if (last?.of === view) return last.seen
    const seen = doom.inShape(view, shape)
    const nodes = new Map(seen.nodes)
    for (const { id } of doom.slidesOf(view)) {
      const parts = [doom.deckNode(view), view.nodes.get(id), ...doom.descendantsOf(view, id)]
      const was = laid.get(id)
      const kept =
        was !== undefined && sameIds(was.parts, parts)
          ? was
          : { parts, nodes: [seen.nodes.get(id)!, ...doom.descendantsOf(seen, id)] }
      for (const node of kept.nodes) nodes.set(node.id, node)
      laid.set(id, kept)
    }
    const deck = doom.deckNode(last?.seen ?? seen)!
    if (last !== null && doom.deckNode(last.of) === doom.deckNode(view)) nodes.set(deck.id, deck)
    last = { of: view, seen: seen === view ? view : { ...seen, nodes } }
    return last.seen
  }
}
