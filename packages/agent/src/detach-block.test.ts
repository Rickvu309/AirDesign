import * as doom from "@airdesign/doom"
import { starts } from "@airdesign/doom/testing"
import { style } from "@airdesign/taste"
import { expect, it } from "vitest"

import { callTool, type Session } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"

const shape = (view: doom.Doom) => [...view.nodes.values()].map(({ rev: _rev, ...node }) => JSON.stringify(node)).sort()

it("detaches a block whole as a person's layer menu does, keeps its layers, and undoing the run links it back", async () => {
  const host = memoryDecks(
    () => doom.doomFromTree({ theme: style("consulting")!.theme, slides: [{ children: [] }] }).doom,
  )
  let calls = 0
  const session: Session = { agent: "detach", mint: () => `d-${String(++calls)}` }
  const call = (tool: string, args: Record<string, unknown>) => {
    session.once = `call-${String(++calls)}`
    return callTool(tool, args, session, host)
  }
  const saved = () => [...host.decks.values()][0]!
  const { deck } = (await call("airdesign_execute", { script: 'createDeck({ style: "consulting" })' })).fields
  const block = (
    await call("airdesign_execute", {
      deck,
      script: 'insert({ kind: "block", block: "column", parent: get().slides[0] })',
    })
  ).fields.result as doom.NodeId
  const linked = saved()
  const person = doom.land(linked, [{ node: block, prop: "origin", value: null }], {
    author: { kind: "person", id: "person" },
    once: "person-detach",
    measure: doom.measureWith({}),
    starts,
  })
  if (doom.isRefusal(person)) throw new Error(JSON.stringify(person))

  const detached = await call("airdesign_execute", { deck, script: `update({ target: "${block}", detach: true })` })
  expect(detached.fields).toMatchObject({ ok: true })
  expect(doom.propOf(saved().nodes.get(block), "origin")).toBeUndefined()
  expect(shape(saved())).toEqual(shape(person.after))

  const undone = await call("airdesign_undo_run", { deck, runId: detached.fields.runId })
  expect(undone.fields).toMatchObject({ ok: true })
  expect(doom.propOf(saved().nodes.get(block), "origin")).toEqual(doom.propOf(linked.nodes.get(block), "origin"))

  const inner = doom.childrenOf(saved(), block)[0]!.id
  const plain = await call("airdesign_execute", { deck, script: `update({ target: "${inner}", detach: true })` })
  expect(plain.fields).toMatchObject({ ok: false, field: "target" })
  expect(doom.propOf(saved().nodes.get(block), "origin")).toEqual(doom.propOf(linked.nodes.get(block), "origin"))
})
