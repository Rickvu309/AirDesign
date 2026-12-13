import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { expect, it } from "vitest"

import { scriptLimits } from "./budget.js"
import { callTool, type Session } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"

const motor = {
  studio: { materials: [{ name: "Steel", finish: "steel" }] },
  parts: [
    { name: "Stator", material: "Steel", shape: { kind: "cylinder", radius: 6, bore: 4, height: 8, segments: 16 } },
    { name: "Rotor", material: "Steel", shape: { kind: "cylinder", radius: 3, height: 8, segments: 16 } },
  ],
}

it("undoes and redoes an agent's run that pulled a part out", { timeout: scriptLimits.ms * 4 }, async () => {
  const host = memoryDecks(() => doom.doomFromTree({ theme: testTheme, slides: [{ children: [] }] }).doom)
  let calls = 0
  const session: Session = { agent: "pose", mint: () => `pose-${String(++calls)}` }
  const call = (tool: string, args: Record<string, unknown>) => {
    session.once = `call-${String(++calls)}`
    return callTool(tool, args, session, host)
  }
  const made = await call("airdesign_execute", {
    script: `createDeck(); insert({ kind: "block", block: "figure", parent: get().slides[0], ...${JSON.stringify(motor)} })`,
  })
  expect(made.ok, JSON.stringify(made.fields).slice(0, 400)).toBe(true)
  const { deck, result: figure } = made.fields
  await call("airdesign_stop_run", { deck, runId: made.fields.runId })
  const pose = { apart: 0, parts: [{ on: "Rotor", offset: [0, 0, 12] }] }
  const pulled = await call("airdesign_execute", {
    deck,
    script: `update({ target: ${JSON.stringify(figure)}, props: { pose: ${JSON.stringify(pose)} } })`,
  })
  expect(pulled.ok, JSON.stringify(pulled.fields).slice(0, 400)).toBe(true)
  const read = async () =>
    (await call("airdesign_execute", { deck, script: `get({ target: ${JSON.stringify(figure)} }).origin.props.pose` }))
      .fields.result
  expect(await read()).toEqual(pose)
  const undone = await call("airdesign_undo_run", { deck, runId: pulled.fields.runId })
  expect(undone.ok, JSON.stringify(undone.fields).slice(0, 400)).toBe(true)
  expect(await read()).toEqual({ apart: 0 })
  const redone = await call("airdesign_undo_run", { deck, runId: pulled.fields.runId, redo: true })
  expect(redone.ok, JSON.stringify(redone.fields).slice(0, 400)).toBe(true)
  expect(await read()).toEqual(pose)
})
