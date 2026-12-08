import fc from "fast-check"
import { expect, it } from "vitest"
import { slideOf } from "../model/doom-walk.js"
import { applyEdit, isRefusal, nodeId, rev, type Doom, type Landed, type NodeId, type Write } from "../index.js"
import { agent, create, ids, land, once, place, sampleDeck, textOf } from "../testing/sample-deck.js"

const other = nodeId("t:8")
const layers = [ids.slide, ids.card, ids.side, ids.title, ids.caption] as const
const holders = [ids.slide, ids.card, ids.side, other] as const

const agentWrite: fc.Arbitrary<Write> = fc.oneof(
  fc.record({ node: fc.constantFrom(...layers), prop: fc.constant("parent" as const), value: fc.constant(null) }),
  fc
    .record({ node: fc.constantFrom(ids.card, ids.side, ids.title, ids.caption), into: fc.constantFrom(...holders) })
    .map(({ node, into }) => ({ node, prop: "parent" as const, value: place(into) })),
  fc.record({ node: fc.constantFrom(...layers), prop: fc.constant("name" as const), value: fc.constantFrom("A", "B") }),
  fc.record({
    node: fc.constantFrom(ids.title, ids.caption),
    prop: fc.constant("text" as const),
    value: fc.constant(textOf("Agent")),
  }),
)

type Case = {
  readonly typed: readonly NodeId[]
  readonly stopped: boolean
  readonly tagged: boolean
  readonly writes: readonly Write[]
}

const cases: fc.Arbitrary<Case> = fc.record({
  typed: fc.uniqueArray(fc.constantFrom(ids.card, ids.side, ids.title, ids.caption), { minLength: 1, maxLength: 2 }),
  stopped: fc.boolean(),
  tagged: fc.boolean(),
  writes: fc.array(agentWrite, { minLength: 1, maxLength: 3 }),
})

const run = (doom: Doom, phase: "start" | "stop") =>
  applyEdit(doom, { once: once(), author: agent("r1"), writes: [], phase, rev: rev(doom.rev + 1) }) as Doom

function setUp(typed: readonly NodeId[], stopped: boolean): Doom {
  const two = land(sampleDeck(), create(other, "slide", ids.row))
  let doom = run(two, "start")
  doom = land(
    doom,
    [
      { node: ids.title, prop: "text" as const, value: textOf("Mine"), base: doom.revs.get(ids.title)!.get("text")! },
    ].filter((write) => typed.includes(write.node)),
  )
  doom = land(
    doom,
    typed.filter((node) => node !== ids.title).map((node) => ({ node, prop: "name" as const, value: "Mine" })),
  )
  return stopped ? run(doom, "stop") : doom
}

const seen = (doom: Doom, node: NodeId) => JSON.stringify([doom.nodes.get(node), slideOf(doom, node) ?? null])

it("keeps every layer a person wrote during a run, and where it sits, from any agent edit of that run", () => {
  fc.assert(
    fc.property(cases, ({ typed, stopped, tagged, writes }) => {
      const before = setUp(typed, stopped)
      const edit: Landed = {
        once: once(),
        author: agent("r1"),
        writes,
        rev: rev(before.rev + 1),
        ...(tagged ? { runUndo: { run: "r1", undone: true } } : {}),
      }
      const after = applyEdit(before, edit)
      if (isRefusal(after)) return
      for (const node of before.runs.get("r1")!.guarded) expect(seen(after, node), node).toBe(seen(before, node))
    }),
  )
})

it("refuses an agent removing the frame that holds a layer the person typed in during the run", () => {
  const doom = setUp([ids.title], false)
  const removed = applyEdit(doom, {
    once: once(),
    author: agent("r1"),
    writes: [{ node: ids.card, prop: "parent", value: null }],
    rev: rev(doom.rev + 1),
  })
  expect(removed).toMatchObject({ refused: "person", node: ids.card })
})

it("refuses an agent's undo of its own stopped run that writes over what the person typed", () => {
  const doom = setUp([ids.title], true)
  const undo = applyEdit(doom, {
    once: once(),
    author: agent("r1"),
    writes: [{ node: ids.title, prop: "text", value: textOf("Agent"), base: doom.revs.get(ids.title)!.get("text")! }],
    runUndo: { run: "r1", undone: true },
    rev: rev(doom.rev + 1),
  })
  expect(undo).toMatchObject({ refused: "person", node: ids.title })
})
