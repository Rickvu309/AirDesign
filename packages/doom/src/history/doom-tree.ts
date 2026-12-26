import { type OrderKey, orderKeyBetween } from "../model/index.js"
import { countsOf, hasDeck, landEdit } from "./apply-edit.js"
import { type NodeId, nodeId, rev } from "../model/index.js"
import type { Props } from "../model/index.js"
import { isRefusal, type Refusal } from "../model/index.js"
import { type Doom, type Edit, type Write, emptyDoom } from "../model/index.js"
import { type Product, type Theme } from "../model/index.js"
import { handWriteKey } from "../model/index.js"

type Settable = Partial<Omit<Props, "type" | "parent" | "theme" | "size" | "name">>
type Ids = Readonly<Record<string, NodeId>>
type Made<T> = T | ((earlier: Ids) => T)

export const sizeWrites = (
  deck: NodeId,
  { w, h, product = "deck" }: Props["size"] & { readonly product?: Product },
) => [
  { node: deck, prop: "size" as const, value: { w, h } },
  ...(product === "deck" ? [] : [{ node: deck, prop: "product" as const, value: product }]),
]

export class TreeRefused extends Error {
  readonly refusal: Refusal

  constructor(refusal: Refusal) {
    super(JSON.stringify(refusal))
    this.name = "TreeRefused"
    this.refusal = refusal
  }
}

export type TreeNode = {
  readonly type: "frame" | "shape"
  readonly name?: string
  readonly key?: string
  readonly was?: readonly (readonly string[])[]
  readonly props?: Made<Settable>
  readonly children?: readonly TreeNode[]
}
export type TreeSlide = {
  readonly name?: string
  readonly props?: Made<Pick<Settable, "fills" | "layout" | "hidden" | "notes" | "transition" | "skipped" | "timing">>
  readonly children: readonly TreeNode[]
}
export type Tree = {
  readonly theme: Theme
  readonly language?: string
  readonly name?: string
  readonly size?: { readonly w: number; readonly h: number; readonly product?: Product }
  readonly slides: readonly TreeSlide[]
}
export type Grown = {
  readonly doom: Doom
  readonly slides: readonly NodeId[]
  readonly ids: Ids
  readonly edit: Edit
}

export function propWrites(node: NodeId, given: Readonly<Record<string, unknown>>): readonly Write[] {
  return Object.entries(given).flatMap(([prop, value]): readonly Write[] =>
    prop === "hand"
      ? Object.keys(value as Props["hand"]).map((field) => ({ node, prop: handWriteKey(field), value: true }))
      : [{ node, prop: prop as never, value }],
  )
}

export function doomFromTree(tree: Tree): Grown {
  const writes: Write[] = []
  const ids: Record<string, NodeId> = {}
  let counter = 0
  const mint = (name: string | undefined): NodeId => {
    counter += 1
    const id = nodeId(`n:${String(counter)}`)
    if (name !== undefined) ids[name] = id
    return id
  }
  const add = (
    type: string,
    parent: { readonly id: NodeId; readonly at: OrderKey } | null,
    name: string | undefined,
    props: Made<Settable> | undefined,
  ): NodeId => {
    const id = mint(name)
    writes.push({ node: id, prop: "type", value: type })
    if (parent !== null) writes.push({ node: id, prop: "parent", value: parent })
    if (name !== undefined) writes.push({ node: id, prop: "name", value: name })
    const given = typeof props === "function" ? props(ids) : props
    writes.push(...propWrites(id, given ?? {}))
    return id
  }
  const grow = (parent: NodeId, nodes: readonly TreeNode[]): void => {
    let after: OrderKey | null = null
    for (const node of nodes) {
      after = orderKeyBetween(after, null)
      const id = add(node.type, { id: parent, at: after }, node.name, node.props)
      grow(id, node.children ?? [])
    }
  }
  const deck = mint("deck")
  writes.push({ node: deck, prop: "type", value: "deck" }, { node: deck, prop: "name", value: tree.name ?? "deck" })
  writes.push({ node: deck, prop: "theme", value: tree.theme })
  if (tree.language !== undefined) writes.push({ node: deck, prop: "language", value: tree.language })
  writes.push(...sizeWrites(deck, tree.size ?? { w: 1920, h: 1080 }))
  const row = add("slideRow", { id: deck, at: orderKeyBetween(null, null) }, undefined, undefined)
  const slides: NodeId[] = []
  let after: OrderKey | null = null
  for (const slide of tree.slides) {
    after = orderKeyBetween(after, null)
    const id = add("slide", { id: row, at: after }, slide.name, slide.props)
    slides.push(id)
    grow(id, slide.children)
  }
  const edit: Edit = { once: "tree", author: { kind: "person", id: "tree" }, writes }
  const landing = landEdit(
    emptyDoom,
    { ...edit, rev: rev(1) },
    { counts: () => countsOf(emptyDoom), deck: () => hasDeck(emptyDoom), scratch: true },
  )
  if (isRefusal(landing)) throw new TreeRefused(landing)
  return { doom: landing.doom, slides, ids, edit }
}
