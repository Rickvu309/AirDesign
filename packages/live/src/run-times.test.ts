import { readDeckId, type DoomRunTimes } from "@airdesign/catalog"
import { expect, it } from "vitest"

import { runTurnsOf } from "./run-turns.js"

const named = readDeckId("deck-runs")
if (!named.ok) throw new Error("deck id")
const deck = named.deck

function turns(answer: DoomRunTimes, asked: () => void = () => undefined) {
  const unused = () => {
    throw new Error("not used")
  }
  return runTurnsOf({
    remote: {
      create: unused,
      open: unused,
      edit: unused,
      since: unused,
      runs: async () => {
        asked()
        return answer
      },
    },
    deck,
    view: unused,
    author: { kind: "person", id: "tab" },
    nextOnce: () => "once",
    measure: unused,
    catchUp: async () => ({ ok: true }),
    sync: async () => ({ ok: true }),
    hold: async () => true,
    server: unused,
    readRun: unused,
    turned: new Map(),
    pressedOn: () => {
      throw new Error("no press")
    },
    land: unused,
    undone: unused,
    redone: unused,
  })
}

it("hands each run's time and, for the person's own agent, the deck it read before writing", async () => {
  const at = "2026-12-11T03:00:00.000Z"
  const read = { from: '"Board plan"', template: false, readers: 3 }
  const found = await turns({ ok: true, deck, times: { r1: at, r2: at }, reads: { r1: read } }).runTimes(["r1", "r2"])
  expect(found?.times).toEqual(
    new Map([
      ["r1", Date.parse(at)],
      ["r2", Date.parse(at)],
    ]),
  )
  expect(found?.reads).toEqual(new Map([["r1", read]]))
})

it("answers no marks when the server sends none", async () => {
  const found = await turns({ ok: true, deck, times: {}, reads: {} }).runTimes(["r1"])
  expect(found?.reads).toEqual(new Map())
})

it("asks the server nothing for no runs and answers empty", async () => {
  let asked = 0
  const found = await turns({ ok: true, deck, times: {}, reads: {} }, () => {
    asked += 1
  }).runTimes([])
  expect(found).toEqual({ times: new Map(), reads: new Map() })
  expect(asked).toBe(0)
})
