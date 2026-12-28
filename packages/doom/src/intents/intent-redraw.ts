import { pasteWrites } from "../history/index.js"
import { childrenOf, descendantsOf, type NodeId, sameValue, type Write } from "../model/index.js"
import { grownPiece } from "./intent-copy.js"
import { type Draft, keysAfter, living, put, stop, type Values } from "./intent-draft.js"
import type { Redraw } from "./intent-read.js"

export function compileRedraw(draft: Draft, { target, props, added, gone }: Redraw): void {
  const inside = new Set([
    living(draft, target, "target").id,
    ...descendantsOf(draft.doom, target).map((each) => each.id),
  ])
  const held = (id: NodeId, field: string) => (inside.has(id) ? living(draft, id, field) : stop("missing", id, field))
  for (const [id, values] of props) {
    const node = held(id, "props") as Readonly<Record<string, unknown>>
    const changed = Object.entries(values).filter(([prop, value]) => !sameValue(node[prop] ?? null, value))
    put(draft, id, Object.fromEntries(changed) as Values)
  }
  for (const id of gone) draft.writes.push({ node: held(id, "gone").id, prop: "parent", value: null })
  for (const { parent, after, lifted = [], pieces } of added) {
    if (held(parent, "parent").type !== "frame") stop("shape", parent, "parent", "form", { code: "slide-or-frame" })
    const keys = keysAfter(draft, parent, after, lifted.length + pieces.length, new Set(lifted))
    for (const [at, id] of lifted.entries())
      draft.writes.push({ node: held(id, "lifted").id, prop: "parent", value: { id: parent, at: keys[at]! } })
    for (const [at, piece] of pieces.entries()) {
      const grown = grownPiece(draft, piece, "added")
      const root = childrenOf(grown.doom, grown.slides[0]!)[0]!
      const copies = pasteWrites({ view: grown.doom, roots: [root.id] }, draft.doom, parent, draft.mint)
      const slot = { id: parent, at: keys[lifted.length + at]! }
      const placed = (write: Write): Write =>
        write.node === copies.made.get(root.id) && write.prop === "parent" ? { ...write, value: slot } : write
      draft.writes.push(...copies.writes.map(placed))
    }
  }
}
