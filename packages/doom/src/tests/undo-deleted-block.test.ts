import { expect, it } from "vitest"
import { land, replacedBy, undo } from "../history/index.js"
import type { RunEdit, Undoable, Undoing } from "../history/index.js"
import type { Author, Doom, Landed, NodeId, Write } from "../model/index.js"
import { descendantsOf, isRefusal, propOf } from "../model/index.js"
import { agentDeck, build, compiled, lastChild, minter, runName } from "../testing/agent-fixtures.js"
import { measure } from "../testing/doom-fixtures-art.js"
import { kpi, solid, type KpiProps } from "../testing/kpi-block.js"
import { ids, person } from "../testing/sample-deck.js"
import { starts } from "../testing/start-rules.js"

const short = { value: "42", label: "Revenue" }
const long = { value: "57", label: "Revenue", delta: "+3%" }
const other: Author = { kind: "person", id: "other" }
const agent: Author = { kind: "agent", id: "aira", run: runName }

type Step = { readonly before: Doom; readonly after: Doom; readonly edit: Landed }

function by(doom: Doom, author: Author, writes: readonly Write[]): Step {
  const landing = land(doom, writes, { author, once: `edit-${String(doom.rev)}`, measure, starts })
  if (isRefusal(landing)) throw new Error(JSON.stringify(landing))
  return { before: doom, after: landing.after, edit: { ...landing.edit, rev: landing.after.rev } }
}

function undone(now: Doom, author: Author, undoable: Undoable): Undoing {
  const made = undo(now, undoable, { author, once: `undo-${String(now.rev)}`, measure, owned: new Set() })
  if (isRefusal(made)) throw new Error(JSON.stringify(made))
  return made
}

const stepOf = ({ before, edit }: Step): Undoable => ({ step: edit, before })
const runOf = ({ before, edit }: Step): Undoable => {
  const ran: RunEdit = { ...edit, replaced: replacedBy(before, edit) }
  return { run: [ran], started: before }
}

function drawn(doom: Doom, root: NodeId): readonly (string | undefined)[] {
  return descendantsOf(doom, root).flatMap((node) => {
    const text = propOf(node, "text")
    return text === undefined ? [] : [text.chars]
  })
}

const wordsOf = ({ value, label, delta }: KpiProps) => [value, label, ...(delta === undefined ? [] : [delta])]

function deletedAfterChange(author: Author, was: KpiProps, next: KpiProps) {
  const doom = build(agentDeck(), { op: "paste", piece: kpi(was), parent: ids.slide, box: { x: 300, y: 200 } })
  const root = lastChild(doom, ids.slide).id
  const redraw = compiled(doom, { op: "rebuild", target: root, base: kpi(was), next: kpi(next) }, minter("r"))
  const change = by(doom, author, redraw)
  const gone = by(change.after, other, [{ node: root, prop: "parent", value: null }])
  return { root, change, gone }
}

it.each([
  ["an agent run", agent, runOf, short, long],
  ["an agent run", agent, runOf, long, short],
  ["a person's step", person, stepOf, short, long],
  ["a person's step", person, stepOf, long, short],
] as const)(
  "undoing %s that changed a block's data while the block is deleted brings the block back with words its data holds",
  (_name, author, undoableOf, was, next) => {
    const { root, change, gone } = deletedAfterChange(author, was, next)
    const { after } = undone(gone.after, person, undoableOf(change))
    const back = undone(after, other, stepOf(gone)).after
    const props = propOf(back.nodes.get(root), "origin")?.props as KpiProps
    expect(props).toEqual(next)
    expect(drawn(back, root).toSorted()).toEqual(wordsOf(props).toSorted())
  },
)

it("undoes an agent run once the block it changed is back", () => {
  const { root, change, gone } = deletedAfterChange(agent, short, long)
  expect(undone(gone.after, person, runOf(change)).edit.writes).toEqual([])
  const back = undone(gone.after, other, stepOf(gone)).after
  const { after } = undone(back, person, runOf(change))
  expect(propOf(after.nodes.get(root), "origin")?.props).toEqual(short)
  expect(drawn(after, root).toSorted()).toEqual(wordsOf(short).toSorted())
})

it("takes back the rest of an agent run while one block it changed is deleted", () => {
  const { root, change } = deletedAfterChange(agent, short, long)
  const both = by(change.before, agent, [
    ...change.edit.writes.map(({ base: _base, ...write }) => write),
    { node: ids.card, prop: "fills", value: solid("accent3") },
  ])
  const gone = by(both.after, other, [{ node: root, prop: "parent", value: null }])
  const { after } = undone(gone.after, person, runOf(both))
  expect(propOf(after.nodes.get(ids.card), "fills")).toEqual(propOf(both.before.nodes.get(ids.card), "fills"))
})

it("takes back an agent's recolour of a layer in a block deleted since, whose data the agent left alone", () => {
  const doom = build(agentDeck(), { op: "paste", piece: kpi(short), parent: ids.slide, box: { x: 300, y: 200 } })
  const root = lastChild(doom, ids.slide).id
  const value = descendantsOf(doom, root).find((node) => propOf(node, "name") === "Value")!.id
  const recolour = by(doom, agent, [{ node: value, prop: "fills", value: solid("accent3") }])
  const gone = by(recolour.after, other, [{ node: root, prop: "parent", value: null }])
  const { after } = undone(gone.after, person, runOf(recolour))
  const back = undone(after, other, stepOf(gone)).after
  expect(propOf(back.nodes.get(value), "fills")).toEqual(solid("accent1"))
  expect(propOf(back.nodes.get(root), "origin")?.props).toEqual(short)
})

const staysOf = ({ kept, left, waiting }: Undoing) => ({ kept, left, waiting })
const nothingStays = { kept: [], left: [], waiting: [] }

it.each([
  ["only a block", []],
  ["a block and a recolour", [{ node: ids.card, prop: "fills", value: solid("accent3") }]],
] as const)("undoes an agent run that made %s, naming nothing as staying once the block is deleted", (_name, more) => {
  const doom = agentDeck()
  const paste = compiled(
    doom,
    { op: "paste", piece: kpi(short), parent: ids.slide, box: { x: 300, y: 200 } },
    minter("p"),
  )
  const made = by(doom, agent, [...paste, ...more])
  const root = lastChild(made.after, ids.slide).id
  const inside = descendantsOf(made.after, root).map(({ id }) => id)
  const gone = by(made.after, other, [{ node: root, prop: "parent", value: null }])
  const back = undone(gone.after, person, runOf(made))
  expect(staysOf(back)).toEqual(nothingStays)
  expect(inside.filter((node) => propOf(back.after.nodes.get(node), "parent") !== null)).toEqual([])
  expect(propOf(back.after.nodes.get(ids.card), "fills")).toEqual(propOf(doom.nodes.get(ids.card), "fills"))
})

it("names no layer as staying when an agent run added it to a block deleted since", () => {
  const { change, gone } = deletedAfterChange(agent, short, long)
  expect(staysOf(undone(gone.after, person, runOf(change)))).toEqual(nothingStays)
})
