import { expect, it } from "vitest"
import { childrenOf, parentOf, propOf } from "../model/index.js"
import type { Author, Doom, Landed, NodeId, Write } from "../model/index.js"
import { isRefusal } from "../model/index.js"
import { orderKeyBetween } from "../model/index.js"
import { invertRun, land, landOn, replacedBy, undo } from "../history/index.js"
import { agent, ids, person } from "../testing/sample-deck.js"
import { agentDeck, build, compiled, lastChild, minter, runName } from "../testing/agent-fixtures.js"
import { measure } from "../testing/doom-fixtures-art.js"
import { kpi } from "../testing/kpi-block.js"
import { starts } from "../testing/start-rules.js"

const first = { value: "42", label: "Revenue", delta: "+3%" }
const second = { value: "57", label: "Revenue" }

function by(doom: Doom, author: Author, writes: readonly Write[]): { after: Doom; edit: Landed } {
  const landing = land(doom, writes, { author, once: `edit-${String(doom.rev)}`, measure, starts })
  if (isRefusal(landing)) throw new Error(JSON.stringify(landing))
  return { after: landing.after, edit: { ...landing.edit, rev: landing.after.rev } }
}

const valueOf = (doom: Doom, root: NodeId) => {
  const figures = childrenOf(doom, root).find((each) => propOf(each, "name") === "Figures")!
  return propOf(
    childrenOf(doom, figures.id).find((each) => propOf(each, "name") === "Value"),
    "text",
  )?.chars
}

function redrawnThenMoved(author: Author) {
  const doom = build(agentDeck(), { op: "paste", piece: kpi(first), parent: ids.slide, box: { x: 300, y: 200 } })
  const root = lastChild(doom, ids.slide).id
  const redraw = compiled(doom, { op: "rebuild", target: root, base: kpi(first), next: kpi(second) }, minter("r"))
  const redrawn = by(doom, author, redraw)
  const front = parentOf(childrenOf(redrawn.after, ids.slide)[0])!.at
  const moved = by(redrawn.after, person, [
    { node: root, prop: "parent", value: { id: ids.slide, at: orderKeyBetween(null, front) } },
  ])
  return { doom, root, redrawn, moved }
}

it("an undo of an agent's run puts a chart's data back with its numbers after a person moved the chart behind another layer", () => {
  const { doom, root, redrawn, moved } = redrawnThenMoved(agent(runName))
  expect(valueOf(moved.after, root)).toBe("57")
  const { writes } = invertRun(moved.after, [{ ...redrawn.edit, replaced: replacedBy(doom, redrawn.edit) }])
  const after = landOn(moved.after, { once: "undo-run", author: person, writes })
  if (isRefusal(after)) throw new Error(JSON.stringify(after))
  expect(propOf(after.nodes.get(root), "origin")).toEqual({ block: "kpi", props: first })
  expect(valueOf(after, root)).toBe("42")
})

it("an undo of a person's redraw puts a chart's data back with its numbers after another person moved the chart behind another layer", () => {
  const { doom, root, redrawn, moved } = redrawnThenMoved({ kind: "person", id: "other" })
  const undone = undo(
    moved.after,
    { step: redrawn.edit, before: doom },
    { author: { kind: "person", id: "other" }, once: "undo", measure, owned: new Set() },
  )
  if (isRefusal(undone)) throw new Error(JSON.stringify(undone))
  expect(propOf(undone.after.nodes.get(root), "origin")).toEqual({ block: "kpi", props: first })
  expect(valueOf(undone.after, root)).toBe("42")
})

it("an undo of an agent's run that unlinked a chart links it again after a person moved the chart behind another layer", () => {
  const doom = build(agentDeck(), { op: "paste", piece: kpi(first), parent: ids.slide, box: { x: 300, y: 200 } })
  const root = lastChild(doom, ids.slide).id
  const delta = childrenOf(doom, root).find((each) => propOf(each, "name") === "Delta")!.id
  const removed = by(doom, agent(runName), [{ node: delta, prop: "parent", value: null }])
  expect(propOf(removed.after.nodes.get(root), "origin")).toBeUndefined()
  const front = parentOf(childrenOf(removed.after, ids.slide)[0])!.at
  const moved = by(removed.after, person, [
    { node: root, prop: "parent", value: { id: ids.slide, at: orderKeyBetween(null, front) } },
  ])
  const { writes } = invertRun(moved.after, [{ ...removed.edit, replaced: replacedBy(doom, removed.edit) }])
  expect(writes).toContainEqual(
    expect.objectContaining({ node: root, prop: "origin", value: { block: "kpi", props: first } }),
  )
})
