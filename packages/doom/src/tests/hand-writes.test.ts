import { describe, expect, it } from "vitest"
import { compileIntents, intentWrites } from "../intents/index.js"
import { applyEdit, duplicateWrites, land, onTop, undo } from "../history/index.js"
import type { TreeNode } from "../history/index.js"
import { childrenOf, completedEdit, isRefusal, propOf, rev } from "../model/index.js"
import type { Author, Doom, Text, Write } from "../model/index.js"
import type { NodeId } from "../model/index.js"
import { agent, ids, person } from "../testing/sample-deck.js"
import { agentDeck, build, lastChild, minter } from "../testing/agent-fixtures.js"
import { measure, words } from "../testing/doom-fixtures-art.js"
import { type KpiProps, kpi, solid } from "../testing/kpi-block.js"
import { placement } from "../testing/placement-rules.js"
import { starts } from "../testing/start-rules.js"

const first = { value: "42", label: "Revenue", delta: "+3%" }
const second = { value: "57", label: "Revenue" }
let edits = 0

const fresh = (piece: TreeNode): TreeNode => ({
  ...piece,
  props: { ...(piece.props as object), hand: { block: true } },
})

function layer(doom: Doom, root: NodeId, ...names: readonly string[]): NodeId {
  let at = root
  for (const name of names) at = childrenOf(doom, at).find((child) => propOf(child, "name") === name)!.id
  return at
}

function placedBlock(drawn = true) {
  const piece = drawn ? fresh(kpi(first)) : kpi(first)
  const doom = build(agentDeck(), { op: "paste", piece, parent: ids.slide, box: { x: 300, y: 200 } })
  const root = lastChild(doom, ids.slide).id
  return {
    doom,
    root,
    value: layer(doom, root, "Figures", "Value"),
    label: layer(doom, root, "Figures", "Label"),
    delta: layer(doom, root, "Delta"),
  }
}

function landed(doom: Doom, writes: readonly Write[], author: Author = person) {
  const landing = land(doom, writes, { author, once: `edit-${String((edits += 1))}`, measure, starts })
  if (isRefusal(landing)) throw new Error(JSON.stringify(landing))
  return landing
}

function redrawn(doom: Doom, root: NodeId, base: TreeNode, next: TreeNode) {
  const made = intentWrites(doom, [{ op: "rebuild", target: root, base, next }], { mint: minter(), placement, starts })
  if ("refused" in made) throw new Error(JSON.stringify(made))
  return { after: landed(doom, made.writes).after, writes: made.writes, dropped: made.droppedEdits }
}

const handOf = (doom: Doom, node: NodeId) => propOf(doom.nodes.get(node), "hand")
const marksIn = (writes: readonly Write[]) => writes.filter(({ prop }) => prop.startsWith("hand."))
const linked = (doom: Doom, root: NodeId) => propOf(doom.nodes.get(root), "origin") !== undefined
const textAt = (doom: Doom, node: NodeId) => propOf(doom.nodes.get(node), "text")
const bold = (text: Text): Text => ({ ...text, spans: [{ end: text.chars.length, bold: true }] })

function withFill(piece: TreeNode, name: string, fills: unknown): TreeNode {
  const props = typeof piece.props === "function" ? {} : piece.props
  return {
    ...piece,
    ...(piece.name === name ? { props: { ...props, fills } as never } : {}),
    ...(piece.children === undefined ? {} : { children: piece.children.map((child) => withFill(child, name, fills)) }),
  }
}

const drawing = (props: KpiProps) => kpi(props)

describe("a write a person or an agent makes inside a block marks its field", () => {
  it("marks a colour set on a layer in the same edit and keeps the block linked", () => {
    const { doom, root, value } = placedBlock()
    const { after, edit } = landed(doom, [{ node: value, prop: "fills", value: solid("accent3") }])
    expect(marksIn(edit.writes)).toEqual([{ node: value, prop: "hand.fills", value: true }])
    expect(handOf(after, value)).toEqual({ fills: true })
    expect(linked(after, root)).toBe(true)
  })

  it("marks an agent's write through its intents the same way", () => {
    const { doom, value } = placedBlock()
    const made = compileIntents(doom, [{ op: "update", target: value, fill: "accent2" }], {
      author: agent("run-1"),
      once: "agent-edit",
      mint: minter(),
      placement,
      starts,
    })
    if ("refused" in made) throw new Error(JSON.stringify(made))
    expect(marksIn(made.edit.writes)).toEqual([{ node: value, prop: "hand.fills", value: true }])
    expect(handOf(made.after, value)).toEqual({ fills: true })
  })

  it("marks only the sides a move of the block changes, new words with their runs, and a bold run alone", () => {
    const { doom, root, label } = placedBlock()
    const box = propOf(doom.nodes.get(root), "box")!
    const moved = landed(doom, [{ node: root, prop: "box", value: { ...box, x: box.x + 40 } }]).after
    expect(handOf(moved, root)).toEqual({ block: true, "box.x": true })
    const retyped = landed(moved, [{ node: label, prop: "text", value: words("Net revenue") }]).after
    expect(handOf(retyped, label)).toEqual({ "text.chars": true, "text.spans": true })
    const { doom: other, label: plain } = placedBlock()
    const bolded = landed(other, [{ node: plain, prop: "text", value: bold(textAt(other, plain)!) }]).after
    expect(handOf(bolded, plain)).toEqual({ "text.spans": true })
  })

  it("marks nothing for a write that leaves its field as it was or outside a block", () => {
    const { doom, value } = placedBlock()
    const same = landed(doom, [{ node: value, prop: "fills", value: propOf(doom.nodes.get(value), "fills") }])
    expect(same.edit.writes).toEqual([])
    const outside = landed(doom, [{ node: ids.title, prop: "fills", value: solid("accent3") }])
    expect(marksIn(outside.edit.writes)).toEqual([])
  })

  it("keeps the mark of a later hand write when an earlier one is undone", () => {
    const { doom, value } = placedBlock()
    const mine = landed(doom, [{ node: value, prop: "fills", value: solid("accent3") }])
    const theirs = landed(mine.after, [{ node: value, prop: "fills", value: solid("accent2") }], {
      kind: "person",
      id: "other",
    })
    expect(marksIn(theirs.edit.writes)).toEqual([{ node: value, prop: "hand.fills", value: true }])
    const step = { ...mine.edit, rev: mine.after.rev }
    const back = undo(
      theirs.after,
      { step, before: doom },
      { author: person, measure, once: "undo", owned: new Set([step.rev]) },
    )
    if (isRefusal(back)) throw new Error(JSON.stringify(back))
    expect(propOf(back.after.nodes.get(value), "fills")).toEqual(solid("accent2"))
    expect(handOf(back.after, value)).toEqual({ fills: true })
  })

  it("marks nothing for a redraw, a new block, a duplicate or a raw heal", () => {
    const { doom, root, value } = placedBlock()
    expect(marksIn(redrawn(doom, root, drawing(first), drawing(second)).writes)).toEqual([])
    const pasted = landed(
      doom,
      intentWritesOf(doom, { op: "paste", piece: fresh(kpi(second)), parent: ids.slide, box: { x: 0, y: 0 } }),
    )
    expect(marksIn(pasted.edit.writes).map(({ prop }) => prop)).toEqual(["hand.block"])
    const copy = duplicateWrites(doom, [root], minter("d"))
    expect(marksIn(landed(doom, copy.writes).edit.writes).map(({ prop }) => prop)).toEqual(["hand.block"])
    expect(handOf(raw(doom, [{ node: value, prop: "fills", value: solid("accent3") }]), value)).toBeUndefined()
  })

  it("detaches the block and marks nothing for a field no hand edit keeps", () => {
    const { doom, root, value } = placedBlock()
    const { after, edit } = landed(doom, [{ node: value, prop: "radius", value: 8 }])
    expect(marksIn(edit.writes)).toEqual([])
    expect(linked(after, root)).toBe(false)
  })

  it("adds no mark where the server adds a detach, and keeps a marked field through it", () => {
    const { doom, root, value } = placedBlock()
    const marked = landed(doom, [{ node: value, prop: "fills", value: solid("accent3") }]).after
    const writes: readonly Write[] = [{ node: value, prop: "radius", value: 8 }]
    const sent = { once: "old-tab", author: person, writes }
    const done = completedEdit(marked, sent)
    expect(marksIn(done.writes)).toEqual([])
    expect(done.writes).toContainEqual({ node: root, prop: "origin", value: null })
    const after = raw(marked, done.writes)
    expect(propOf(after.nodes.get(value), "fills")).toEqual(solid("accent3"))
    expect(handOf(after, value)).toEqual({ fills: true })
  })

  it("takes the mark away with its field on undo and brings both back on redo", () => {
    const { doom, value } = placedBlock()
    const made = landed(doom, [{ node: value, prop: "fills", value: solid("accent3") }])
    const step = { ...made.edit, rev: made.after.rev }
    const by = { author: person, measure }
    const back = undo(made.after, { step, before: doom }, { ...by, once: "undo", owned: new Set([step.rev]) })
    if (isRefusal(back)) throw new Error(JSON.stringify(back))
    expect(propOf(back.after.nodes.get(value), "fills")).toEqual(propOf(doom.nodes.get(value), "fills"))
    expect(handOf(back.after, value)).toBeUndefined()
    const undone = { ...back.edit, rev: back.after.rev }
    const again = undo(
      back.after,
      { step: undone, before: made.after },
      { ...by, once: "redo", owned: new Set([undone.rev]) },
    )
    if (isRefusal(again)) throw new Error(JSON.stringify(again))
    expect(propOf(again.after.nodes.get(value), "fills")).toEqual(solid("accent3"))
    expect(handOf(again.after, value)).toEqual({ fills: true })
  })

  it("brings back a block's drawing mark and its layers' marks when an undone insert is redone", () => {
    const { doom } = placedBlock()
    const made = landed(doom, intentWritesOf(doom, { op: "paste", piece: fresh(kpi(second)), parent: ids.slide }))
    const root = lastChild(made.after, ids.slide).id
    const step = { ...made.edit, rev: made.after.rev }
    const by = { author: person, measure }
    const back = undo(made.after, { step, before: doom }, { ...by, once: "undo", owned: new Set([step.rev]) })
    if (isRefusal(back)) throw new Error(JSON.stringify(back))
    const undone = { ...back.edit, rev: back.after.rev }
    const again = undo(
      back.after,
      { step: undone, before: made.after },
      { ...by, once: "redo", owned: new Set([undone.rev]) },
    )
    if (isRefusal(again)) throw new Error(JSON.stringify(again))
    expect(handOf(again.after, root)).toEqual({ block: true })
  })

  it("leaves a redrawn field and its mark alone on redo, putting a mark back only with its field", () => {
    const { doom, root, value } = placedBlock()
    const made = landed(doom, [{ node: value, prop: "fills", value: solid("accent3") }])
    const step = { ...made.edit, rev: made.after.rev }
    const by = { author: person, measure }
    const back = undo(made.after, { step, before: doom }, { ...by, once: "undo", owned: new Set([step.rev]) })
    if (isRefusal(back)) throw new Error(JSON.stringify(back))
    const undone = { ...back.edit, rev: back.after.rev }
    const next = withFill(drawing(second), "Value", solid("accent2"))
    const drawn = redrawn(back.after, root, drawing(first), next).after
    expect(propOf(drawn.nodes.get(value), "fills")).toEqual(solid("accent2"))
    const again = undo(
      drawn,
      { step: undone, before: made.after },
      { ...by, once: "redo", owned: new Set([undone.rev]) },
    )
    if (isRefusal(again)) throw new Error(JSON.stringify(again))
    expect(propOf(again.after.nodes.get(value), "fills")).toEqual(solid("accent2"))
    expect(handOf(again.after, value)).toBeUndefined()
  })
})

function raw(doom: Doom, writes: readonly Write[]): Doom {
  const edit = onTop(doom, { once: `raw-${String((edits += 1))}`, author: person, writes })
  const after = applyEdit(doom, { ...edit, rev: rev(doom.rev + 1) })
  if (isRefusal(after)) throw new Error(JSON.stringify(after))
  return after
}

function intentWritesOf(doom: Doom, intent: Parameters<typeof intentWrites>[1][number]): readonly Write[] {
  const made = intentWrites(doom, [intent], { mint: minter("p"), placement, starts })
  if ("refused" in made) throw new Error(JSON.stringify(made))
  return made.writes
}

describe("a redraw keeps every marked field and draws the rest", () => {
  it("keeps a marked colour although it equals the drawing it replaced, and draws its neighbours", () => {
    const { doom, root, value, label } = placedBlock(false)
    const recoloured = landed(doom, [{ node: value, prop: "fills", value: solid("accent2") }]).after
    const chance = withFill(drawing(first), "Value", solid("accent2"))
    const { after } = redrawn(recoloured, root, chance, drawing({ ...second, label: "Net" }))
    expect(propOf(after.nodes.get(value), "fills")).toEqual(solid("accent2"))
    expect(textAt(after, value)?.chars).toBe("57")
    expect(textAt(after, label)?.chars).toBe("Net")
  })

  it("draws an unmarked field of a fresh block even when what it showed came from older code", () => {
    const { doom, root, value } = placedBlock()
    const older = raw(doom, [{ node: value, prop: "text", value: words("41") }])
    const { after } = redrawn(older, root, drawing(first), drawing(second))
    expect(textAt(after, value)?.chars).toBe("57")
  })

  it("keeps a bold run while the words stay, and draws new runs and drops the mark once the words change", () => {
    const { doom, root, label } = placedBlock()
    const bolded = landed(doom, [{ node: label, prop: "text", value: bold(textAt(doom, label)!) }]).after
    const kept = redrawn(bolded, root, drawing(first), drawing({ ...first, value: "43" })).after
    expect(textAt(kept, label)).toEqual(bold(textAt(doom, label)!))
    expect(handOf(kept, label)).toEqual({ "text.spans": true })
    const changed = redrawn(kept, root, drawing({ ...first, value: "43" }), drawing({ ...first, label: "Net" }))
    expect(textAt(changed.after, label)).toEqual(words("Net"))
    expect(handOf(changed.after, label)).toBeUndefined()
    expect(marksIn(changed.writes)).toEqual([{ node: label, prop: "hand.text.spans", value: null }])
  })

  it("names a dropped layer as an edit lost only when it carries a mark", () => {
    const { doom, root, delta } = placedBlock()
    const hidden = landed(doom, [{ node: delta, prop: "hidden", value: true }]).after
    expect(redrawn(hidden, root, drawing(first), drawing(second)).dropped).toEqual([delta])
    const older = raw(doom, [{ node: delta, prop: "text", value: words("+4%") }])
    expect(redrawn(older, root, drawing(first), drawing(second)).dropped).toEqual([])
  })

  it("keeps a moved block where the person put it through a redraw", () => {
    const { doom, root } = placedBlock()
    const box = propOf(doom.nodes.get(root), "box")!
    const moved = landed(doom, [{ node: root, prop: "box", value: { ...box, x: 700 } }]).after
    const at = propOf(redrawn(moved, root, drawing(first), drawing(second)).after.nodes.get(root), "box")!
    expect(at.x).toBe(700)
  })

  it("carries marks and the drawing mark to a duplicate", () => {
    const { doom, root, value } = placedBlock()
    const recoloured = landed(doom, [{ node: value, prop: "fills", value: solid("accent3") }]).after
    const copy = duplicateWrites(recoloured, [root], minter("d"))
    const after = landed(recoloured, copy.writes).after
    expect(handOf(after, copy.made.get(root)!)).toEqual({ block: true })
    expect(handOf(after, copy.made.get(value)!)).toEqual({ fills: true })
  })
})

function faded(piece: TreeNode, opacity: number): TreeNode {
  const props = typeof piece.props === "function" ? {} : piece.props
  const own = piece.name === "Value" || piece.name === "Label"
  return {
    ...piece,
    ...(own ? { props: { ...props, opacity, bound: { opacity: "part.bar.faded" } } as never } : {}),
    ...(piece.children === undefined ? {} : { children: piece.children.map((child) => faded(child, opacity)) }),
  }
}

describe("a redraw keeps a layer's opacity where a newer tab marked it", () => {
  const block = () => {
    const doom = build(agentDeck(), {
      op: "paste",
      piece: fresh(faded(kpi(first), 0.46)),
      parent: ids.slide,
      box: { x: 300, y: 200 },
    })
    const root = lastChild(doom, ids.slide).id
    return { doom, root, value: layer(doom, root, "Figures", "Value"), label: layer(doom, root, "Figures", "Label") }
  }
  const opacityOf = (doom: Doom, node: NodeId) => propOf(doom.nodes.get(node), "opacity")
  const boundOf = (doom: Doom, node: NodeId) => propOf(doom.nodes.get(node), "bound")

  it("lands the opacity a newer tab sets with its mark, keeps the block linked, and keeps it through redraws", () => {
    const { doom, root, value, label } = block()
    const solidBar = landed(doom, [
      { node: value, prop: "opacity", value: 1 },
      { node: value, prop: "hand.opacity" as never, value: true },
    ])
    expect(marksIn(solidBar.edit.writes)).toEqual([{ node: value, prop: "hand.opacity", value: true }])
    expect(linked(solidBar.after, root)).toBe(true)
    expect(boundOf(solidBar.after, value)).toBeUndefined()
    const once = redrawn(solidBar.after, root, faded(drawing(first), 0.46), faded(drawing(second), 0.3)).after
    expect([opacityOf(once, value), boundOf(once, value), handOf(once, value)]).toEqual([
      1,
      undefined,
      { opacity: true },
    ])
    expect([opacityOf(once, label), boundOf(once, label)]).toEqual([0.3, { opacity: "part.bar.faded" }])
    const twice = redrawn(
      once,
      root,
      faded(drawing(second), 0.3),
      faded(drawing({ ...second, label: "Net" }), 0.6),
    ).after
    expect([opacityOf(twice, value), opacityOf(twice, label), linked(twice, root)]).toEqual([1, 0.6, true])
  })

  it("marks an opacity a person or an agent sets inside a block, keeps the block linked, and keeps it through redraws", () => {
    const { doom, root, value, label } = block()
    const { after, edit } = landed(doom, [{ node: value, prop: "opacity", value: 0.4 }])
    expect(marksIn(edit.writes)).toEqual([{ node: value, prop: "hand.opacity", value: true }])
    expect([linked(after, root), handOf(after, value), boundOf(after, value)]).toEqual([
      true,
      { opacity: true },
      undefined,
    ])
    const once = redrawn(after, root, faded(drawing(first), 0.46), faded(drawing(second), 0.3)).after
    expect([opacityOf(once, value), opacityOf(once, label), linked(once, root)]).toEqual([0.4, 0.3, true])
    const made = compileIntents(doom, [{ op: "update", target: label, opacity: 0.7 }], {
      author: agent("run-1"),
      once: "agent-fade",
      mint: minter(),
      placement,
      starts,
    })
    if ("refused" in made) throw new Error(JSON.stringify(made))
    expect(marksIn(made.edit.writes)).toEqual([{ node: label, prop: "hand.opacity", value: true }])
    expect([opacityOf(made.after, label), handOf(made.after, label), linked(made.after, root)]).toEqual([
      0.7,
      { opacity: true },
      true,
    ])
  })

  it("takes away the mark an agent call leaves when it sets an opacity its own data change drew over back to what it was", () => {
    const { doom, root, value } = block()
    const made = compileIntents(
      doom,
      [
        { op: "rebuild", target: root, base: faded(drawing(first), 0.46), next: faded(drawing(second), 0.3) },
        { op: "update", target: value, opacity: 0.46 },
      ],
      { author: agent("run-1"), once: "agent-call", mint: minter(), placement, starts },
    )
    if ("refused" in made) throw new Error(JSON.stringify(made))
    const step = { ...made.edit, rev: made.after.rev }
    expect([opacityOf(made.after, value), handOf(made.after, value)]).toEqual([0.46, { opacity: true }])
    const back = undo(made.after, { step, before: doom }, { author: person, measure, once: "undo", owned: new Set() })
    if (isRefusal(back)) throw new Error(JSON.stringify(back))
    expect([opacityOf(back.after, value), handOf(back.after, value), boundOf(back.after, value)]).toEqual([
      0.46,
      undefined,
      { opacity: "part.bar.faded" },
    ])
  })

  it("takes the opacity and its mark away together on undo, keeping the block linked, and brings both back on redo", () => {
    const { doom, root, value } = block()
    const made = landed(doom, [
      { node: value, prop: "opacity", value: 1 },
      { node: value, prop: "hand.opacity" as never, value: true },
    ])
    const step = { ...made.edit, rev: made.after.rev }
    const by = { author: person, measure }
    const back = undo(made.after, { step, before: doom }, { ...by, once: "undo", owned: new Set([step.rev]) })
    if (isRefusal(back)) throw new Error(JSON.stringify(back))
    expect([opacityOf(back.after, value), handOf(back.after, value), linked(back.after, root)]).toEqual([
      0.46,
      undefined,
      true,
    ])
    const undone = { ...back.edit, rev: back.after.rev }
    const again = undo(
      back.after,
      { step: undone, before: made.after },
      { ...by, once: "redo", owned: new Set([undone.rev]) },
    )
    if (isRefusal(again)) throw new Error(JSON.stringify(again))
    expect([opacityOf(again.after, value), handOf(again.after, value), linked(again.after, root)]).toEqual([
      1,
      { opacity: true },
      true,
    ])
  })

  it("keeps a block linked when the server meets an opacity sent beside its mark, or on a layer already marked", () => {
    const { doom, value } = block()
    const sent = (writes: readonly Write[]) => ({ once: "newer-tab", author: person, writes })
    const marking = sent([
      { node: value, prop: "opacity", value: 1 },
      { node: value, prop: "hand.opacity" as never, value: true },
    ])
    expect(completedEdit(doom, marking)).toBe(marking)
    const marked = raw(doom, marking.writes)
    const again = sent([{ node: value, prop: "opacity", value: 0.8 }])
    expect(completedEdit(marked, again)).toBe(again)
  })
})
