import { expect, it } from "vitest"
import { childrenOf, handOf, propOf } from "../model/index.js"
import type { Author, Doom, Landed, NodeId, Write } from "../model/index.js"
import { isRefusal } from "../model/index.js"
import { land, replacedBy, undo } from "../history/index.js"
import { agent, ids, person } from "../testing/sample-deck.js"
import { agentDeck, build, compiled, lastChild, minter } from "../testing/agent-fixtures.js"
import { measure } from "../testing/doom-fixtures-art.js"
import { kpi } from "../testing/kpi-block.js"
import { starts } from "../testing/start-rules.js"

const first = { value: "42", label: "Revenue", delta: "+3%" }
const accent = (n: number) => [{ kind: "solid" as const, color: { var: `accent${String(n)}` } }]

function by(doom: Doom, author: Author, writes: readonly Write[]): { after: Doom; edit: Landed } {
  const phase = author.kind === "agent" ? { phase: "start" as const } : {}
  const landing = land(doom, writes, { author, once: `edit-${String(doom.rev)}`, measure, starts, ...phase })
  if (isRefusal(landing)) throw new Error(JSON.stringify(landing))
  return { after: landing.after, edit: { ...landing.edit, rev: landing.after.rev } }
}

const drawn = (props: Parameters<typeof kpi>[0]) => {
  const tree = kpi(props)
  return { ...tree, props: { ...tree.props, hand: { block: true } } } as ReturnType<typeof kpi>
}

function placed() {
  const doom = build(agentDeck(), { op: "paste", piece: drawn(first), parent: ids.slide, box: { x: 300, y: 200 } })
  const root = lastChild(doom, ids.slide).id
  const figures = childrenOf(doom, root).find((each) => propOf(each, "name") === "Figures")!
  const value = childrenOf(doom, figures.id).find((each) => propOf(each, "name") === "Value")!
  return { doom, root, value }
}

function runUndone(before: Doom, now: Doom, ran: Landed) {
  const back = undo(
    now,
    { run: [{ ...ran, replaced: replacedBy(before, ran) }] },
    { author: person, once: "undo-run", measure, owned: new Set(), runUndo: { run: "a", undone: true } },
  )
  if (isRefusal(back)) throw new Error(JSON.stringify(back))
  return back.after
}

function dataChanged(doom: Doom, root: NodeId) {
  const next = drawn({ ...first, value: "57" })
  return by(doom, agent("b"), compiled(doom, { op: "rebuild", target: root, base: drawn(first), next }, minter("r")))
    .after
}

it.each([
  ["a person", person],
  ["another agent", agent("c")],
] as const)(
  "an undo of an agent's recolour keeps %s's later recolour and its mark, through the next data change",
  (_who, later) => {
    const { doom, root, value } = placed()
    const ran = by(doom, agent("a"), [{ node: value.id, prop: "fills", value: accent(2) }])
    const theirs = by(ran.after, later, [{ node: value.id, prop: "fills", value: accent(3) }])
    const back = runUndone(doom, theirs.after, ran.edit)
    expect(handOf(back.nodes.get(value.id))).toEqual(handOf(theirs.after.nodes.get(value.id)))
    expect(propOf(dataChanged(back, root).nodes.get(value.id), "fills")).toEqual(accent(3))
  },
)

it("an undo of an agent's typed label keeps a person's later retype and its marks, through the next data change", () => {
  const { doom, root, value } = placed()
  const typed = (chars: string) => ({ ...propOf(value, "text")!, chars })
  const ran = by(doom, agent("a"), [{ node: value.id, prop: "text", value: typed("42 pts") }])
  const retyped = by(ran.after, person, [{ node: value.id, prop: "text", value: typed("45 pts") }])
  const back = runUndone(doom, retyped.after, ran.edit)
  expect(handOf(back.nodes.get(value.id))).toEqual(handOf(retyped.after.nodes.get(value.id)))
  expect(propOf(dataChanged(back, root).nodes.get(value.id), "text")?.chars).toBe("45 pts")
})

it("an undo of an agent's recolour keeps the colour a person chose again after trying another", () => {
  const { doom, value } = placed()
  const ran = by(doom, agent("a"), [{ node: value.id, prop: "fills", value: accent(2) }])
  const tried = by(ran.after, person, [{ node: value.id, prop: "fills", value: accent(3) }])
  const again = by(tried.after, person, [{ node: value.id, prop: "fills", value: accent(2) }])
  const back = runUndone(doom, again.after, ran.edit)
  expect([propOf(back.nodes.get(value.id), "fills"), handOf(back.nodes.get(value.id))]).toEqual([
    accent(2),
    handOf(again.after.nodes.get(value.id)),
  ])
})

it("an undo of an agent's run keeps a second agent's run that wrote the same colour again, through the next data change", () => {
  const { doom, root, value } = placed()
  const ran = by(doom, agent("a"), [{ node: value.id, prop: "fills", value: accent(2) }])
  const tried = by(ran.after, person, [{ node: value.id, prop: "fills", value: accent(3) }])
  const same = by(tried.after, agent("c"), [{ node: value.id, prop: "fills", value: accent(2) }])
  const back = runUndone(doom, same.after, ran.edit)
  expect(handOf(back.nodes.get(value.id))).toEqual(handOf(same.after.nodes.get(value.id)))
  expect(propOf(dataChanged(back, root).nodes.get(value.id), "fills")).toEqual(accent(2))
})
