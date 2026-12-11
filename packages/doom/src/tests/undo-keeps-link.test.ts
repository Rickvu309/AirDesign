import { expect, it } from "vitest"
import { childrenOf, propOf } from "../model/index.js"
import type { Author, Doom, Landed, NodeId, Write } from "../model/index.js"
import { isRefusal } from "../model/index.js"
import { land, undo } from "../history/index.js"
import { ids, person } from "../testing/sample-deck.js"
import { agentDeck, build, compiled, lastChild, minter } from "../testing/agent-fixtures.js"
import { measure } from "../testing/doom-fixtures-art.js"
import { kpi, solid } from "../testing/kpi-block.js"
import { starts } from "../testing/start-rules.js"

const first = { value: "42", label: "Revenue", delta: "+3%" }
const second = { value: "57", label: "Revenue" }
const other: Author = { kind: "person", id: "other" }

function by(doom: Doom, author: Author, writes: readonly Write[]): { after: Doom; edit: Landed } {
  const landing = land(doom, writes, { author, once: `edit-${String(doom.rev)}`, measure, starts })
  if (isRefusal(landing)) throw new Error(JSON.stringify(landing))
  return { after: landing.after, edit: { ...landing.edit, rev: landing.after.rev } }
}

function undoneBy(author: Author, before: Doom, now: Doom, edit: Landed): Doom {
  const undone = undo(
    now,
    { step: edit, before },
    { author, once: `undo-${String(now.rev)}`, measure, owned: new Set() },
  )
  if (isRefusal(undone)) throw new Error(JSON.stringify(undone))
  return undone.after
}

const linked = (doom: Doom, root: NodeId) => propOf(doom.nodes.get(root), "origin") !== undefined

function child(doom: Doom, root: NodeId, ...names: readonly string[]): NodeId {
  let at = root
  for (const name of names) at = childrenOf(doom, at).find((each) => propOf(each, "name") === name)!.id
  return at
}

it.each([
  ["recoloured", [{ prop: "fills", value: solid("accent3") }]],
  ["faded", [{ prop: "opacity", value: 0.5 }]],
] as const)(
  "an undo puts a redraw's origin back over another person's unlink and its undo when that person since %s a layer, which marks it",
  (_change, sets) => {
    const doom = build(agentDeck(), { op: "paste", piece: kpi(first), parent: ids.slide, box: { x: 300, y: 200 } })
    const root = lastChild(doom, ids.slide).id
    const value = child(doom, root, "Figures", "Value")
    const redraw = compiled(doom, { op: "rebuild", target: root, base: kpi(first), next: kpi(second) }, minter("r"))
    const redrawn = by(doom, person, redraw)
    const rounded = by(redrawn.after, other, [{ node: root, prop: "radius", value: 12 }])
    expect(linked(rounded.after, root)).toBe(false)
    const back = undoneBy(other, redrawn.after, rounded.after, rounded.edit)
    expect(linked(back, root)).toBe(true)
    const marked = by(
      back,
      other,
      sets.map((set) => ({ node: value, ...set })),
    )
    const fields = Object.fromEntries(sets.map(({ prop }) => [prop, true]))
    expect(propOf(marked.after.nodes.get(value), "hand")).toEqual(fields)
    const after = undoneBy(person, doom, marked.after, redrawn.edit)
    expect(propOf(after.nodes.get(root), "origin")).toEqual({ block: "kpi", props: first })
    expect(propOf(after.nodes.get(value), "hand")).toEqual(fields)
    for (const { prop, value: set } of sets) expect(propOf(after.nodes.get(value), prop)).toEqual(set)
  },
)
