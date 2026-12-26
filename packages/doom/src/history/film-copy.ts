import {
  castsOf,
  childrenOf,
  deckNode,
  descendantsOf,
  type Doom,
  filmWriteKey,
  materialsOf,
  type Node,
  type NodeId,
  onDeck,
  type OrderKey,
  orderKeyBetween,
  parentOf,
  propOf,
  type Props,
  recast,
  type Shot,
  shotBlock,
  slideOf,
  type Write,
} from "../model/index.js"
import { type Clipboard, type Copies, type Placement, remappedValue } from "./copy-writes.js"
import { shotOf } from "./film-rules.js"

type Material = ReturnType<typeof materialsOf>[number][1]

const filmOf = (view: Doom) => propOf(deckNode(view), "film")
const shotBehind = ({ from }: Material): NodeId | undefined => ("shot" in from ? from.shot : undefined)
const castsAt = (node: Node | undefined): readonly string[] => {
  const shot = node === undefined ? undefined : shotOf(node)
  return shot === undefined ? [] : castsOf(shot)
}

function standing(view: Doom): ReadonlyMap<string, Material> {
  return new Map(
    materialsOf(filmOf(view)).filter(([, material]) => {
      const slide = shotBehind(material)
      return slide === undefined || onDeck(view.nodes, slide)
    }),
  )
}

const placesOn = (view: Doom, slide: NodeId): ReadonlyMap<NodeId, NodeId> =>
  new Map(descendantsOf(view, slide).map(({ id }, at) => [id, String(at) as NodeId]))

const inOrder = (_: string, value: unknown): unknown =>
  typeof value === "object" && value !== null && !Array.isArray(value)
    ? Object.fromEntries(Object.entries(value).toSorted(([left], [right]) => (left < right ? -1 : 1)))
    : value

function comparing() {
  const seen = new Map<string, string>()
  const lookOf = (value: unknown): string => {
    const text = JSON.stringify(value, inOrder)
    const look = seen.get(text) ?? String(seen.size)
    seen.set(text, look)
    return look
  }
  return (view: Doom, materials: ReadonlyMap<string, Material>) => {
    const known = new Map<string, string>()
    const layerLook = (node: Node, places: ReadonlyMap<NodeId, NodeId>): string => {
      const [line, motion, timing] = [propOf(node, "geometry"), propOf(node, "motion"), propOf(node, "timing")]
      const shot = shotOf(node)
      const looks = new Map(castsAt(node).map((cast) => [cast, materialLook(cast) ?? ""]))
      return lookOf({
        ...node,
        ...{ id: 0, rev: 0, parent: 0, skipped: 0 },
        ...(shot === undefined ? {} : { origin: recast(shot, looks) }),
        ...(line === undefined ? {} : { geometry: remappedValue("geometry", line, places) }),
        ...(motion === undefined ? {} : { motion: remappedValue("motion", motion, places) }),
        ...(timing === undefined ? {} : { timing: remappedValue("timing", timing, places) }),
        layers: childrenOf(view, node.id).map((layer) => layerLook(layer, places)),
      })
    }
    const materialLook = (id: string): string | undefined => {
      const material = materials.get(id)
      if (known.has(id) || material === undefined) return known.get(id)
      known.set(id, "")
      const { from } = material
      const slide = "shot" in from ? view.nodes.get(from.shot) : undefined
      const shows =
        "shot" in from && slide !== undefined
          ? { beat: from.beat, shows: layerLook(slide, placesOn(view, slide.id)) }
          : from
      const look = lookOf({ ...material, from: shows })
      known.set(id, look)
      return look
    }
    return materialLook
  }
}

const castsUnder = (view: Doom, root: NodeId): readonly string[] =>
  [view.nodes.get(root), ...descendantsOf(view, root)].flatMap(castsAt)

function slideRowOf(view: Doom, id: NodeId): NodeId {
  const slide = slideOf(view, id)
  return parentOf(slide === undefined ? undefined : view.nodes.get(slide))?.id ?? id
}

const above = (view: Doom, node: Node): Node | undefined => {
  const parent = parentOf(node)
  return parent == null ? undefined : view.nodes.get(parent.id)
}

const bare = (node: Node): Node => ({ id: node.id, rev: node.rev, type: node.type, parent: parentOf(node) }) as Node

export function clipping({ view, roots }: Clipboard): Doom {
  const materials = new Map(materialsOf(filmOf(view)))
  const nodes = new Map<NodeId, Node>()
  const taken = new Set<NodeId>()
  const waiting = [...roots]
  for (let root = waiting.pop(); root !== undefined; root = waiting.pop()) {
    const top = view.nodes.get(root)
    if (top === undefined || taken.has(root)) continue
    taken.add(root)
    for (const node of [top, ...descendantsOf(view, root)]) nodes.set(node.id, node)
    for (let up = above(view, top); up !== undefined && !nodes.has(up.id); up = above(view, up))
      nodes.set(up.id, up.type === "deck" ? up : bare(up))
    for (const cast of castsUnder(view, root)) {
      const material = materials.get(cast)
      const shown = material === undefined ? undefined : shotBehind(material)
      if (shown !== undefined) waiting.push(shown)
    }
  }
  const children = new Map<NodeId, readonly NodeId[]>()
  for (const [id, all] of view.children) {
    const left = all.filter((child) => nodes.has(child))
    if (left.length > 0) children.set(id, left)
  }
  return { nodes, children, revs: new Map(), rev: view.rev, onces: new Map(), runs: new Map() }
}

function renamed(write: Write, names: ReadonlyMap<string, string>): Write {
  const origin = write.prop === "origin" ? (write.value as Props["origin"]) : undefined
  if (origin?.block !== shotBlock) return write
  return { ...write, value: { ...origin, props: recast(origin.props as unknown as Shot, names) } }
}

function freeName(name: string, taken: Set<string>): string {
  let free = name
  for (let at = 2; taken.has(free); at += 1) free = `${name.slice(0, 35)}-${String(at)}`
  taken.add(free)
  return free
}

export function withMaterials(
  { view, roots, sameFile = false }: Clipboard,
  into: Doom,
  parent: NodeId,
  copies: Copies,
  copy: (placement: Placement) => Copies,
): Copies {
  if ([view, into].some((each) => propOf(deckNode(each), "product") !== "motion")) return copies
  const [theirs, ours] = [standing(view), standing(into)]
  const looks = comparing()
  const [lookThere, lookHere] = [looks(view, theirs), looks(into, ours)]
  const alike = new Map([...ours.keys()].map((id) => [lookHere(id), id]))
  const taken = new Set([...materialsOf(filmOf(into)).map(([id]) => id), ...[...into.nodes.values()].flatMap(castsAt)])
  const names = new Map<string, string>()
  const writes: Write[] = []
  const row = slideRowOf(into, parent)
  let last: OrderKey | null = null
  for (const { prop, value } of copies.writes)
    if (prop === "parent" && (value as Placement["slot"]).id === row) last = (value as Placement["slot"]).at
  last ??= parentOf(childrenOf(into, row).at(-1))?.at ?? null

  const shownAs = (slide: NodeId): NodeId => {
    const beside = sameFile && onDeck(into.nodes, slide) ? slide : copies.made.get(slide)
    if (beside !== undefined) return beside
    last = orderKeyBetween(last, null)
    const shown = copy({ root: slide, slot: { id: row, at: last } })
    const [made] = shown.roots
    writes.push(...shown.writes.filter(({ node, prop }) => node !== made || prop !== "skipped"))
    writes.push({ node: made!, prop: "skipped", value: true })
    bring(castsUnder(view, slide))
    return made!
  }

  const bring = (casts: readonly string[]): void => {
    for (const cast of casts) {
      if (names.has(cast)) continue
      const material = theirs.get(cast)
      const kept = sameFile && (material === undefined || ours.has(cast)) ? cast : alike.get(lookThere(cast))
      const name = kept ?? freeName(cast, taken)
      names.set(cast, name)
      if (kept !== undefined || material === undefined) continue
      const { from } = material
      const value = "shot" in from ? { ...material, from: { ...from, shot: shownAs(from.shot) } } : material
      writes.push({ node: deckNode(into)!.id, prop: filmWriteKey(`material.${name}`), value })
    }
  }

  bring(roots.flatMap((root) => castsUnder(view, root)))
  return { ...copies, writes: [...copies.writes, ...writes].map((write) => renamed(write, names)) }
}
