import { describe, expect, it } from "vitest"
import { compileIntent } from "../intents/intent-compile.js"
import { compileIntents } from "../intents/intent-edit.js"
import type { Intent } from "../intents/intent-read.js"
import { duplicateWrites, pasteWrites } from "../history/copy-writes.js"
import { childrenOf, parentOf, propOf } from "../model/doom-walk.js"
import type { Doom, Write } from "../model/doom.js"
import { type NodeId, nodeId } from "../model/ids.js"
import { land } from "../history/land.js"
import { type OrderKey, orderKeyBetween } from "../model/order-key.js"
import { isRefusal } from "../model/refusal.js"
import { agent, ids, person } from "../testing/sample-deck.js"
import { agentDeck, build, compiled, lastChild, minter, runName } from "../testing/agent-fixtures.js"
import { measure, row, spot, words } from "../testing/doom-fixtures-art.js"
import { kpi, solid } from "../testing/kpi-block.js"
import { placement } from "../testing/placement-rules.js"
import { starts } from "../testing/start-rules.js"
import { undo } from "../history/undo.js"

const first = { value: "42", label: "Revenue", delta: "+3%" }
const second = { value: "57", label: "Revenue" }

function layer(doom: Doom, root: NodeId, ...names: readonly string[]): NodeId {
  let at = root
  for (const name of names) at = childrenOf(doom, at).find((child) => propOf(child, "name") === name)!.id
  return at
}

function placedBlock() {
  const doom = build(agentDeck(), { op: "paste", piece: kpi(first), parent: ids.slide, box: { x: 300, y: 200 } })
  const root = lastChild(doom, ids.slide).id
  return {
    doom,
    root,
    figures: layer(doom, root, "Figures"),
    value: layer(doom, root, "Figures", "Value"),
    label: layer(doom, root, "Figures", "Label"),
    delta: layer(doom, root, "Delta"),
  }
}

function landed(doom: Doom, writes: readonly Write[]) {
  const landing = land(doom, writes, { author: person, once: "edit", measure, starts })
  if (isRefusal(landing)) throw new Error(JSON.stringify(landing))
  return landing
}

const linked = (doom: Doom, root: NodeId) => propOf(doom.nodes.get(root), "origin") !== undefined
const keyOf = (doom: Doom, id: NodeId) => parentOf(doom.nodes.get(id))!.at as OrderKey
const detached = (root: NodeId): Write => ({ node: root, prop: "origin", value: null })

describe("a placed block stays linked to its definition", () => {
  it("through text, colour and hidden edits on its layers, and through moving, resizing or renaming the block", () => {
    const { doom, root, value, label, delta } = placedBlock()
    const edits: readonly (readonly Write[])[] = [
      [{ node: label, prop: "text", value: words("Net revenue") }],
      [{ node: value, prop: "fills", value: solid("accent3") }],
      [{ node: value, prop: "strokes", value: solid("accent2") }],
      [{ node: delta, prop: "hidden", value: true }],
      [
        { node: root, prop: "box", value: spot(500, 300, 600, 300) },
        { node: root, prop: "sizing", value: { w: "fixed", h: "fixed" } },
      ],
      [{ node: root, prop: "parent", value: { id: ids.card, at: orderKeyBetween(null, null) } }],
      [{ node: root, prop: "name", value: "Revenue KPI" }],
    ]
    for (const writes of edits) {
      const { after, edit } = landed(doom, writes)
      expect(edit.writes).toEqual(writes)
      expect(linked(after, root)).toBe(true)
    }
  })

  it("through a copy and a paste, which keep the origin on the copy", () => {
    const { doom, root } = placedBlock()
    const copies = [
      duplicateWrites(doom, [root], minter("c")),
      pasteWrites({ view: doom, roots: [root] }, doom, ids.slide, minter("d")),
    ]
    for (const copy of copies) {
      const { after } = landed(doom, copy.writes)
      const made = copy.made.get(root)!
      expect(propOf(after.nodes.get(made), "origin")).toEqual({ block: "kpi", props: first })
      expect(linked(after, root)).toBe(true)
      const redrawn = compileIntent(
        after,
        { op: "rebuild", target: made, base: kpi(first), next: kpi(second) },
        minter("r"),
        placement,
        starts,
      )
      expect(redrawn).not.toHaveProperty("refused")
    }
  })

  it("through a rebuild, whose own new origin it writes", () => {
    const { doom, root } = placedBlock()
    const writes = compiled(doom, { op: "rebuild", target: root, base: kpi(first), next: kpi(second) }, minter("r"))
    const { after } = landed(doom, writes)
    expect(propOf(after.nodes.get(root), "origin")).toEqual({ block: "kpi", props: second })
  })
})

describe("a structural edit inside a block detaches it in the same edit", () => {
  it("when a layer is added, deleted, moved, moved in or out, resized, renamed or laid out anew", () => {
    const { doom, root, figures, value, label, delta } = placedBlock()
    const made = nodeId("p:1")
    const edits: Readonly<Record<string, readonly Write[]>> = {
      added: [
        { node: made, prop: "type", value: "shape" },
        { node: made, prop: "parent", value: { id: figures, at: orderKeyBetween(keyOf(doom, label), null) } },
      ],
      deleted: [{ node: delta, prop: "parent", value: null }],
      reordered: [
        { node: label, prop: "parent", value: { id: figures, at: orderKeyBetween(null, keyOf(doom, value)) } },
      ],
      movedOut: [
        { node: delta, prop: "parent", value: { id: ids.slide, at: orderKeyBetween(keyOf(doom, root), null) } },
      ],
      movedIn: [
        { node: ids.caption, prop: "parent", value: { id: figures, at: orderKeyBetween(keyOf(doom, label), null) } },
      ],
      resized: [{ node: value, prop: "box", value: spot(24, 24, 200, 96) }],
      renamed: [{ node: value, prop: "name", value: "Amount" }],
      laidOut: [{ node: figures, prop: "layout", value: row() }],
    }
    for (const [name, writes] of Object.entries(edits)) {
      const { after, edit } = landed(doom, writes)
      expect(edit.writes, name).toContainEqual(detached(root))
      expect(linked(after, root), name).toBe(false)
    }
  })

  it("and undoing that edit links the block again", () => {
    const { doom, root, delta } = placedBlock()
    const { after, edit } = landed(doom, [{ node: delta, prop: "parent", value: null }])
    const undone = undo(
      after,
      { step: { ...edit, rev: after.rev }, before: doom },
      { author: person, once: "undo", measure, owned: new Set() },
    )
    if (isRefusal(undone)) throw new Error(JSON.stringify(undone))
    expect(propOf(undone.after.nodes.get(root), "origin")).toEqual({ block: "kpi", props: first })
  })

  it("from an agent the same way as from a person", () => {
    const { doom, root, label, delta } = placedBlock()
    const edited = (intent: Intent) => {
      const result = compileIntents(doom, [intent], {
        author: agent(runName),
        once: "agent-edit",
        mint: minter("a"),
        placement,
        starts,
      })
      if ("refused" in result) throw new Error(JSON.stringify(result))
      return result
    }
    expect(linked(edited({ op: "update", target: label, text: "Net revenue" }).after, root)).toBe(true)
    const removed = edited({ op: "remove", targets: [delta] })
    expect(removed.edit.writes).toContainEqual(detached(root))
    expect(linked(removed.after, root)).toBe(false)
  })

  it("but leaves the origin alone on a block the same edit deletes, as ungrouping it does", () => {
    const { doom, root, figures, delta } = placedBlock()
    const ungrouped = compiled(doom, { op: "ungroup", target: root })
    const deleted: readonly Write[] = [
      { node: delta, prop: "parent", value: null },
      { node: root, prop: "parent", value: null },
    ]
    for (const writes of [ungrouped, deleted]) {
      const { after, edit } = landed(doom, writes)
      expect(edit.writes).not.toContainEqual(detached(root))
      expect(after.nodes.get(root)).toMatchObject({ parent: null, origin: { block: "kpi" } })
    }
    expect(parentOf(landed(doom, ungrouped).after.nodes.get(figures))?.id).toBe(ids.slide)
  })
})
