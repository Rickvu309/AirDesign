import { readDeckId } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"

import { runTurnsOf } from "./run-turns.js"

const named = readDeckId("deck-turns")
if (!named.ok) throw new Error("deck id")
const deck = named.deck

const shown = (undone: boolean): doom.Doom => ({
  ...doom.emptyDoom,
  runs: new Map([["r1", { agent: "aira", name: "Aira", phase: "stopped", undone } as never]]),
})

function turns(at: { view: doom.Doom[]; server: doom.Doom; sent: boolean; afterSend?: doom.Doom }) {
  const unused = () => {
    throw new Error("not used")
  }
  let server = at.server
  let views = [...at.view]
  const asked = { syncs: 0, runs: 0 }
  const host = runTurnsOf({
    remote: {
      create: unused,
      open: unused,
      edit: unused,
      since: unused,
      run: async () => {
        asked.runs += 1
        return { ok: true, edits: [], replaced: [] } as never
      },
    },
    deck,
    view: () => (views.length > 1 ? views.shift()! : views[0]!),
    author: { kind: "person", id: "tab" },
    nextOnce: () => "once",
    measure: unused,
    catchUp: async () => ({ ok: true }),
    sync: async () => {
      asked.syncs += 1
      if (at.afterSend !== undefined) server = at.afterSend
      return at.sent ? { ok: true } : { ok: false, reason: "offline" }
    },
    hold: async () => true,
    server: () => server,
    readRun: unused,
    turned: new Map(),
    pressedOn: () => {
      throw new Error("no press")
    },
    land: unused,
    undone: unused,
    redone: unused,
  })
  return { host, asked, set: (next: doom.Doom[]) => (views = next) }
}

it("sends the tab's own undo before it asks the server for it, and says offline when it cannot", async () => {
  const { host, asked } = turns({ view: [shown(true)], server: shown(false), sent: false })
  expect(await host.redoable("r1")).toEqual({ ok: false, reason: "offline" })
  expect(asked).toEqual({ syncs: 1, runs: 0 })
})

it("asks the server once it holds the undo", async () => {
  const { host, asked } = turns({ view: [shown(true)], server: shown(false), sent: true, afterSend: shown(true) })
  expect(await host.redoable("r1")).toEqual({ ok: false, reason: "unavailable" })
  expect(asked).toEqual({ syncs: 1, runs: 1 })
})

it("sends nothing when the server already holds the undo", async () => {
  const { host, asked } = turns({ view: [shown(true)], server: shown(true), sent: false })
  expect(await host.redoable("r1")).toEqual({ ok: false, reason: "unavailable" })
  expect(asked).toEqual({ syncs: 0, runs: 1 })
})

it("answers nothing to redo when the run came back while the undo was sending", async () => {
  const { host, asked } = turns({ view: [shown(true), shown(false)], server: shown(false), sent: true })
  expect(await host.redoable("r1")).toEqual({ ok: false, reason: "nothing" })
  expect(asked).toEqual({ syncs: 1, runs: 0 })
})
