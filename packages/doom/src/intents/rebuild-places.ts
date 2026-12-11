import { sameValue } from "../model/index.js"
import { childrenOf, propOf } from "../model/index.js"
import type { Doom, Node } from "../model/index.js"
import type { NodeId } from "../model/index.js"

export type Place = readonly string[]

const nameOf = (node: Node) => propOf(node, "name")

const kindOf = (node: Node) => [node.type, propOf(node, "text") === undefined, propOf(node, "geometry")?.kind]

export const sameKind = (one: Node | undefined, two: Node): one is Node =>
  one !== undefined && sameValue(kindOf(one), kindOf(two))

type Named = { readonly own: ReadonlyMap<string, Node>; readonly renamed: ReadonlyMap<string, Node | null> }

export function placesIn(doom: Doom, root: Node, rename: (name: string) => string): (place: Place) => Node | undefined {
  const named = new Map<NodeId, Named>()
  const namedIn = (id: NodeId): Named => {
    const held = named.get(id)
    if (held !== undefined) return held
    const own = new Map<string, Node>()
    const renamed = new Map<string, Node | null>()
    for (const child of childrenOf(doom, id)) {
      const name = nameOf(child) ?? ""
      if (!own.has(name)) own.set(name, child)
      const now = rename(name)
      renamed.set(now, renamed.has(now) ? null : child)
    }
    const made = { own, renamed }
    named.set(id, made)
    return made
  }
  return (place) => {
    let at: Node | undefined = root
    for (const name of place) {
      if (at === undefined) return undefined
      const { own, renamed } = namedIn(at.id)
      at = own.get(name) ?? renamed.get(name) ?? undefined
    }
    return at
  }
}

export function olderPlaces(doom: Doom, was: ReadonlyMap<NodeId, readonly Place[]>): ReadonlyMap<string, Node | null> {
  const places = new Map<string, Node | null>()
  for (const [id, older] of was)
    for (const place of older) {
      const key = place.join("\n")
      places.set(key, places.has(key) ? null : doom.nodes.get(id)!)
    }
  return places
}
