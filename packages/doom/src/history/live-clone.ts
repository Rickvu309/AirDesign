import { copiesOf } from "./copy-writes.js"
import type { Author, Doom, Edit, Node, Write } from "../model/index.js"
import { embeddedPng, childrenOf, deckNode, descendantsOf, parentOf } from "../model/index.js"
import type { NodeId } from "../model/index.js"
import type { Paint } from "../model/index.js"
import type { PropName } from "../model/index.js"
import {
  type DeckDefinitions,
  type DeckValues,
  type Film,
  definitionWriteKey,
  filmWriteKey,
  valueCells,
} from "../model/index.js"

const cloneAuthor: Author = { kind: "person", id: "airdesign" }
const unwritten = new Set(["id", "rev", "type", "parent"])

function ownWrites(node: Node): Write[] {
  const writes: Write[] = [{ node: node.id, prop: "type", value: node.type }]
  const slot = parentOf(node)
  if (slot != null) writes.push({ node: node.id, prop: "parent", value: slot })
  for (const [key, value] of Object.entries(node))
    if (key === "definitions")
      for (const [entry, held] of Object.entries(value as DeckDefinitions))
        writes.push({ node: node.id, prop: definitionWriteKey(entry), value: held })
    else if (key === "film")
      for (const [entry, held] of Object.entries(value as Film))
        writes.push({ node: node.id, prop: filmWriteKey(entry), value: held })
    else if (key === "values") writes.push(...valueCells(node.id, value as DeckValues))
    else if (!unwritten.has(key)) writes.push({ node: node.id, prop: key as PropName, value })
  return writes
}

function cloneOf(source: Doom, heads: readonly Node[], roots: readonly Node[]): Edit {
  const placements = roots.flatMap((root) => {
    const slot = parentOf(root)
    return slot == null ? [] : [{ root: root.id, slot }]
  })
  const copies = copiesOf(source, placements, (id) => id)
  return { once: "clone", author: cloneAuthor, writes: [...heads.flatMap(ownWrites), ...copies.writes] }
}

export function liveClone(source: Doom): Edit {
  const deck = deckNode(source)
  return deck === undefined ? cloneOf(source, [], []) : cloneOf(source, [deck], childrenOf(source, deck.id))
}

export function slideClone(source: Doom, slide: NodeId): Edit {
  const deck = deckNode(source)
  const shown = source.nodes.get(slide)
  const row = source.nodes.get(parentOf(shown)?.id ?? slide)
  if (deck === undefined || shown === undefined || row === undefined) return cloneOf(source, [], [])
  return cloneOf(source, [deck, row], [shown])
}

function* imagesIn(paints: readonly Paint[] | undefined): Iterable<string> {
  for (const paint of paints ?? []) if (paint.kind === "image") yield paint.asset
}

export function imageAssets(source: Doom): ReadonlySet<string> {
  const deck = deckNode(source)
  const assets = new Set<string>()
  if (deck === undefined) return assets
  for (const node of [deck, ...descendantsOf(source, deck.id)]) {
    const painted = node as { readonly fills?: readonly Paint[]; readonly strokes?: readonly Paint[] }
    for (const asset of [...imagesIn(painted.fills), ...imagesIn(painted.strokes)]) assets.add(asset)
  }
  return assets
}

type DeckPicture = { readonly asset: string; readonly name: string; readonly node: NodeId }

export function deckPictures(source: Doom, drawn: (node: NodeId) => boolean = () => false): readonly DeckPicture[] {
  const deck = deckNode(source)
  if (deck === undefined) return []
  const found = new Map<string, DeckPicture>()
  for (const node of descendantsOf(source, deck.id)) {
    if (node.type === "slide") continue
    const painted = node as { readonly fills?: readonly Paint[]; readonly name?: string }
    for (const asset of imagesIn(painted.fills)) {
      if (embeddedPng(asset) || drawn(node.id)) continue
      const name = painted.name ?? ""
      const held = found.get(asset)
      if (held === undefined || (held.name === "" && name !== "")) found.set(asset, { asset, name, node: node.id })
    }
  }
  return [...found.values()]
}
