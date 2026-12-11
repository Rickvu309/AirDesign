import { describe, expect, it } from "vitest"
import { compileIntent } from "../intents/index.js"
import { compileIntents } from "../intents/index.js"
import type { Intent } from "../intents/index.js"
import { duplicateWrites, pasteWrites } from "../history/index.js"
import { cellOf, childrenOf, parentOf, propOf } from "../model/index.js"
import type { Author, Doom, Landed, Write } from "../model/index.js"
import { type NodeId, nodeId } from "../model/index.js"
import { land, landOn } from "../history/index.js"
import { completedEdit, detachingWrites } from "../model/index.js"
import { type OrderKey, orderKeyBetween } from "../model/index.js"
import { isRefusal } from "../model/index.js"
import { agent, ids, person } from "../testing/sample-deck.js"
import { agentDeck, build, compiled, lastChild, minter, runName } from "../testing/agent-fixtures.js"
import { measure, row, spot, words } from "../testing/doom-fixtures-art.js"
import { kpi, solid } from "../testing/kpi-block.js"
import { placement } from "../testing/placement-rules.js"
import { starts } from "../testing/start-rules.js"
import { invertRun, replacedBy, undo } from "../history/index.js"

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
      expect(edit.writes.filter(({ prop }) => cellOf(prop)?.kind !== "mark")).toEqual(writes)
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

  it("but not for a binding the edit drops, which follows the field's own write", () => {
    const { doom, root, value } = placedBlock()
    const tied = (node: NodeId, bound: Readonly<Record<string, string>>): Doom => {
      const at = doom.nodes.get(node)!
      return { ...doom, nodes: new Map(doom.nodes).set(node, { ...at, bound } as typeof at) }
    }
    const rootTied = tied(root, { "box.w": "layout.region.body.w", "sizing.minW": "sizing.kpi.minimum.w" })
    const wider = { node: root, prop: "box" as const, value: spot(300, 200, 900, 300) }
    expect(
      detachingWrites(rootTied, [
        wider,
        { node: root, prop: "bound", value: { "sizing.minW": "sizing.kpi.minimum.w" } },
      ]),
    ).toEqual([])
    expect(detachingWrites(rootTied, [{ node: root, prop: "bound", value: null }])).toEqual([])
    const renamed = { "box.w": "layout.region.wide.w", "sizing.minW": "sizing.kpi.minimum.w" }
    expect(detachingWrites(rootTied, [{ node: root, prop: "bound", value: renamed }])).toEqual([detached(root)])
    const valueTied = tied(value, { "box.w": "layout.region.body.w" })
    const moved = { node: value, prop: "box" as const, value: spot(40, 24, 200, 96) }
    expect(detachingWrites(valueTied, [moved, { node: value, prop: "bound", value: null }])).toEqual([detached(root)])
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

describe("an undo links a block again only when nobody has since changed it in a way that detaches it", () => {
  const other: Author = { kind: "person", id: "other" }
  const by = (doom: Doom, author: Author, writes: readonly Write[]): { after: Doom; edit: Landed } => {
    const landing = land(doom, writes, { author, once: `edit-${String(doom.rev)}`, measure, starts })
    if (isRefusal(landing)) throw new Error(JSON.stringify(landing))
    return { after: landing.after, edit: { ...landing.edit, rev: landing.after.rev } }
  }
  const undoneBy = (before: Doom, now: Doom, edit: Landed) => {
    const undone = undo(now, { step: edit, before }, { author: person, once: "undo", measure, owned: new Set() })
    if (isRefusal(undone)) throw new Error(JSON.stringify(undone))
    return undone.after
  }
  const runUndone = (before: Doom, now: Doom, edit: Landed) =>
    invertRun(now, [{ ...edit, replaced: replacedBy(before, edit) }]).writes

  it("leaves a block detached when another person resized a layer in it after the edit that detached it", () => {
    const { doom, root, value, delta } = placedBlock()
    const removed = by(doom, person, [{ node: delta, prop: "parent", value: null }])
    const resized = by(removed.after, other, [{ node: value, prop: "box", value: spot(24, 24, 200, 96) }])
    const after = undoneBy(doom, resized.after, removed.edit)
    expect(parentOf(after.nodes.get(delta))?.id).toBe(root)
    expect(linked(after, root)).toBe(false)
    expect(propOf(after.nodes.get(value), "box")).toEqual(spot(24, 24, 200, 96))
  })

  it("refuses as stale an undo worked out before another person resized a layer in the block, and lands the same undo worked out after", () => {
    const { doom, root, value, delta } = placedBlock()
    const removed = by(doom, person, [{ node: delta, prop: "parent", value: null }])
    const early = undo(
      removed.after,
      { step: removed.edit, before: doom },
      {
        author: person,
        once: "undo",
        measure,
        owned: new Set(),
      },
    )
    if (isRefusal(early)) throw new Error(JSON.stringify(early))
    expect(early.edit.writes).toContainEqual(expect.objectContaining({ node: root, prop: "origin" }))
    const resized = by(removed.after, other, [{ node: value, prop: "box", value: spot(24, 24, 200, 96) }])
    expect(landOn(resized.after, early.edit)).toEqual(expect.objectContaining({ refused: "stale", node: root }))
    const after = undoneBy(doom, resized.after, removed.edit)
    expect(linked(after, root)).toBe(false)
    expect(propOf(after.nodes.get(value), "box")).toEqual(spot(24, 24, 200, 96))
  })

  it("leaves a block detached when a person moved a layer in it after an agent run that detached it", () => {
    const { doom, value, delta } = placedBlock()
    const removed = by(doom, agent(runName), [{ node: delta, prop: "parent", value: null }])
    const moved = by(removed.after, person, [{ node: value, prop: "box", value: spot(40, 24, 200, 96) }])
    const writes = runUndone(doom, moved.after, removed.edit)
    expect(writes).toContainEqual(expect.objectContaining({ node: delta, prop: "parent" }))
    expect(writes.filter((write) => write.prop === "origin")).toEqual([])
  })

  it("links it again when the later edit only recoloured a layer in it", () => {
    const { doom, root, value, delta } = placedBlock()
    const removed = by(doom, person, [{ node: delta, prop: "parent", value: null }])
    const recoloured = by(removed.after, other, [{ node: value, prop: "fills", value: solid("accent1") }])
    expect(linked(undoneBy(doom, recoloured.after, removed.edit), root)).toBe(true)
    const run = by(doom, agent(runName), [{ node: delta, prop: "parent", value: null }])
    const later = by(run.after, person, [{ node: value, prop: "fills", value: solid("accent1") }])
    expect(runUndone(doom, later.after, run.edit)).toContainEqual(
      expect.objectContaining({ node: root, prop: "origin" }),
    )
  })

  it("leaves it unlinked when another person set an opacity inside it while it was unlinked, which no mark holds", () => {
    const { doom, root, value, delta } = placedBlock()
    const removed = by(doom, person, [{ node: delta, prop: "parent", value: null }])
    const faded = by(removed.after, other, [{ node: value, prop: "opacity", value: 0.5 }])
    expect(propOf(faded.after.nodes.get(value), "hand")).toBeUndefined()
    const after = undoneBy(doom, faded.after, removed.edit)
    expect([linked(after, root), propOf(after.nodes.get(value), "opacity")]).toEqual([false, 0.5])
    const run = by(doom, agent(runName), [{ node: delta, prop: "parent", value: null }])
    const later = by(run.after, person, [{ node: value, prop: "opacity", value: 0.5 }])
    expect(runUndone(doom, later.after, run.edit).filter((write) => write.prop === "origin")).toEqual([])
  })

  it("puts a redraw's origin back when another person since recoloured a layer in it or moved it, which marks those fields", () => {
    const { doom, root, value } = placedBlock()
    const redraw = compiled(doom, { op: "rebuild", target: root, base: kpi(first), next: kpi(second) }, minter("r"))
    const redrawn = by(doom, person, redraw)
    const box = propOf(redrawn.after.nodes.get(root), "box")!
    const marked = by(redrawn.after, other, [
      { node: value, prop: "fills", value: solid("accent3") },
      { node: root, prop: "box", value: { ...box, x: box.x + 40 } },
    ])
    expect(propOf(marked.after.nodes.get(value), "hand")).toEqual({ fills: true })
    expect(propOf(undoneBy(doom, marked.after, redrawn.edit).nodes.get(root), "origin")).toEqual({
      block: "kpi",
      props: first,
    })
  })
  it("puts a redraw's origin back when another person since set a layer's opacity, which marks it", () => {
    const { doom, root, value } = placedBlock()
    const redraw = compiled(doom, { op: "rebuild", target: root, base: kpi(first), next: kpi(second) }, minter("r"))
    const redrawn = by(doom, person, redraw)
    const marked = by(redrawn.after, other, [{ node: value, prop: "opacity", value: 0.5 }])
    expect(linked(marked.after, root)).toBe(true)
    expect(propOf(undoneBy(doom, marked.after, redrawn.edit).nodes.get(root), "origin")).toEqual({
      block: "kpi",
      props: first,
    })
  })
})

describe("an edit lands with the detaches the deck it lands on calls for", () => {
  const sent = (writes: readonly Write[], readBase?: number) => ({
    once: "sent",
    author: person,
    writes,
    ...(readBase === undefined ? {} : { readBase }),
  })

  it("detaches a linked block when a layer in it is resized by an edit worked out while it looked detached", () => {
    const { doom, root, value } = placedBlock()
    const resize: Write = { node: value, prop: "box", value: spot(40, 24, 200, 96) }
    expect(completedEdit(doom, sent([resize])).writes).toEqual([resize, detached(root)])
  })

  it("lands a recolour, a move that unbinds a width, a relink and an edit worked out on a read deck as sent", () => {
    const { doom, root, value } = placedBlock()
    const resize: Write = { node: value, prop: "box", value: spot(40, 24, 200, 96) }
    const kept = [
      sent([{ node: value, prop: "fills", value: solid("accent3") }]),
      sent([
        { node: root, prop: "box", value: spot(500, 300, 600, 300) },
        { node: root, prop: "bound", value: null },
        { node: value, prop: "bound", value: null },
      ]),
      sent([resize, { node: root, prop: "origin", value: propOf(doom.nodes.get(root), "origin")! }]),
      sent([resize], doom.rev),
    ]
    for (const edit of kept) expect(completedEdit(doom, edit)).toBe(edit)
  })

  it("lands a write that brings a bound field to the deck's look as sent, and detaches one that changes more than the bound field or unbinds it", () => {
    const { doom, root, value } = placedBlock()
    const box = propOf(doom.nodes.get(value), "box")!
    const tie: Write = { node: value, prop: "bound", value: { "box.w": "layout.region.body.w" } }
    expect(completedEdit(doom, sent([tie])).writes).toEqual([tie])
    const following = {
      ...doom,
      nodes: new Map(doom.nodes).set(value, {
        ...doom.nodes.get(value)!,
        bound: { "box.w": "layout.region.body.w" },
      } as never),
    } as Doom
    const widened: Write = { node: value, prop: "box", value: { ...box, w: box.w + 40 } }
    const restyle: Write = { node: ids.deck, prop: "values.layout.region.body.w" as never, value: box.w + 40 }
    const rebound = sent([restyle, widened])
    expect(completedEdit(following, rebound)).toBe(rebound)
    expect(completedEdit(following, sent([widened])).writes).toEqual([widened, detached(root)])
    const moved: Write = { node: value, prop: "box", value: { ...box, w: box.w + 40, x: box.x + 10 } }
    expect(completedEdit(following, sent([restyle, moved])).writes).toEqual([restyle, moved, detached(root)])
    const fresh = nodeId("z:1")
    const placed = sent([
      { node: fresh, prop: "box", value: box },
      { node: fresh, prop: "bound", value: { "box.w": "layout.region.body.w" } },
    ])
    expect(completedEdit(following, placed)).toBe(placed)
  })

  it("detaches, without throwing, a write that gives a bound field a place the layer did not hold", () => {
    const { doom, root, value } = placedBlock()
    const stroke = { weight: 3, align: "inside", dash: "solid" } as const
    const tie: Write = {
      node: value,
      prop: "bound",
      value: { "stroke.weight": "line.thick", "stroke.sides.t": "line.thick" },
    }
    const held = {
      ...doom,
      nodes: new Map(doom.nodes).set(value, { ...doom.nodes.get(value)!, stroke } as never),
    } as Doom
    const sided: Write = { node: value, prop: "stroke", value: { ...stroke, sides: { t: 3 } } }
    expect(completedEdit(held, sent([sided, tie])).writes).toEqual([sided, tie, detached(root)])
  })

  it("lands a recolour with the mark a newer tab writes beside it as sent, keeping the block linked", () => {
    const { doom, value, label } = placedBlock()
    const marked = sent([
      { node: value, prop: "fills", value: solid("accent3") },
      { node: value, prop: "hand.fills" as never, value: true },
      { node: label, prop: "text", value: words("Net revenue") },
      { node: label, prop: "hand.text.chars" as never, value: true },
    ])
    expect(completedEdit(doom, marked)).toBe(marked)
  })
})
