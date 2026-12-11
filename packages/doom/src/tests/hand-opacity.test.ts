import { describe, expect, it } from "vitest"
import { compileIntents, intentWrites } from "../intents/index.js"
import { land, undo } from "../history/index.js"
import type { TreeNode } from "../history/index.js"
import { cellOf, childrenOf, isRefusal, propOf } from "../model/index.js"
import type { Doom, NodeId, Write } from "../model/index.js"
import { agent, ids, person } from "../testing/sample-deck.js"
import { agentDeck, build, lastChild, minter } from "../testing/agent-fixtures.js"
import { measure } from "../testing/doom-fixtures-art.js"
import { type KpiProps, kpi } from "../testing/kpi-block.js"
import { placement } from "../testing/placement-rules.js"
import { starts } from "../testing/start-rules.js"

const first = { value: "42", label: "Revenue", delta: "+3%" }
const second = { value: "57", label: "Revenue" }
let edits = 0

const fresh = (piece: TreeNode): TreeNode => ({
  ...piece,
  props: { ...(piece.props as object), hand: { block: true } },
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

function layer(doom: Doom, root: NodeId, ...names: readonly string[]): NodeId {
  let at = root
  for (const name of names) at = childrenOf(doom, at).find((child) => propOf(child, "name") === name)!.id
  return at
}

function block() {
  const doom = build(agentDeck(), {
    op: "paste",
    piece: fresh(faded(kpi(first), 0.46)),
    parent: ids.slide,
    box: { x: 300, y: 200 },
  })
  const root = lastChild(doom, ids.slide).id
  return { doom, root, value: layer(doom, root, "Figures", "Value"), label: layer(doom, root, "Figures", "Label") }
}

function landed(doom: Doom, writes: readonly Write[]) {
  const landing = land(doom, writes, { author: person, once: `edit-${String((edits += 1))}`, measure, starts })
  if (isRefusal(landing)) throw new Error(JSON.stringify(landing))
  return landing
}

function redrawn(doom: Doom, root: NodeId, base: TreeNode, next: TreeNode) {
  const made = intentWrites(doom, [{ op: "rebuild", target: root, base, next }], { mint: minter(), placement, starts })
  if ("refused" in made) throw new Error(JSON.stringify(made))
  return { after: landed(doom, made.writes).after }
}

const drawing = (props: KpiProps) => kpi(props)
const handOf = (doom: Doom, node: NodeId) => propOf(doom.nodes.get(node), "hand")
const marksIn = (writes: readonly Write[]) => writes.filter(({ prop }) => cellOf(prop)?.kind === "mark")
const linked = (doom: Doom, root: NodeId) => propOf(doom.nodes.get(root), "origin") !== undefined
const opacityOf = (doom: Doom, node: NodeId) => propOf(doom.nodes.get(node), "opacity")
const boundOf = (doom: Doom, node: NodeId) => propOf(doom.nodes.get(node), "bound")

describe("an opacity set by hand inside a block", () => {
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
})
