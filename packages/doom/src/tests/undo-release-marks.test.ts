import { expect, it } from "vitest"
import { childrenOf, handOf, propOf } from "../model/index.js"
import type { Author, Doom, Landed, NodeId, Write } from "../model/index.js"
import { isRefusal } from "../model/index.js"
import { invertRun, land, landOn, replacedBy, undo } from "../history/index.js"
import { agent, ids, person } from "../testing/sample-deck.js"
import { agentDeck, build, compiled, lastChild, minter } from "../testing/agent-fixtures.js"
import { measure } from "../testing/doom-fixtures-art.js"
import { kpi } from "../testing/kpi-block.js"
import { starts } from "../testing/start-rules.js"

const first = { value: "42", label: "Revenue", delta: "+3%" }

function by(doom: Doom, author: Author, writes: readonly Write[]): { after: Doom; edit: Landed } {
  const phase = author.kind === "agent" ? { phase: "start" as const } : {}
  const landing = land(doom, writes, { author, once: `edit-${String(doom.rev)}`, measure, starts, ...phase })
  if (isRefusal(landing)) throw new Error(JSON.stringify(landing))
  return { after: landing.after, edit: { ...landing.edit, rev: landing.after.rev } }
}

const valueOf = (doom: Doom, root: NodeId) => {
  const figures = childrenOf(doom, root).find((each) => propOf(each, "name") === "Figures")!
  return childrenOf(doom, figures.id).find((each) => propOf(each, "name") === "Value")!
}

function released() {
  const doom = build(agentDeck(), { op: "paste", piece: kpi(first), parent: ids.slide, box: { x: 300, y: 200 } })
  const root = lastChild(doom, ids.slide).id
  const value = valueOf(doom, root)
  const typed = by(doom, person, [
    { node: value.id, prop: "text", value: { ...propOf(value, "text")!, chars: "42 pts" } },
  ])
  const marks = handOf(typed.after.nodes.get(value.id))
  const release = { node: value.id, fields: Object.keys(marks) }
  const next = kpi({ ...first, value: "57" })
  const writes = compiled(typed.after, { op: "rebuild", target: root, base: kpi(first), next, release }, minter("r"))
  const redrawn = by(typed.after, agent("release"), writes)
  expect(handOf(redrawn.after.nodes.get(value.id))).toEqual({})
  return { typed, redrawn, value: value.id, marks }
}

it("an undo of an agent's call that let a typed label follow the data gives the label its marks back", () => {
  const { typed, redrawn, value, marks } = released()
  const back = undo(
    redrawn.after,
    { step: redrawn.edit, before: typed.after },
    { author: agent("release"), once: "undo", measure, owned: new Set() },
  )
  if (isRefusal(back)) throw new Error(JSON.stringify(back))
  expect(handOf(back.after.nodes.get(value))).toEqual(marks)
})

it("an undo of the agent's run that let a typed label follow the data gives the label its marks back", () => {
  const { typed, redrawn, value, marks } = released()
  const { writes } = invertRun(redrawn.after, [{ ...redrawn.edit, replaced: replacedBy(typed.after, redrawn.edit) }])
  const after = landOn(redrawn.after, { once: "undo-run", author: person, writes })
  if (isRefusal(after)) throw new Error(JSON.stringify(after))
  expect(handOf(after.nodes.get(value))).toEqual(marks)
})
