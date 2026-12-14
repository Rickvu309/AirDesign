import * as doom from "@airdesign/doom"
import { block, callBudgetsFrom, style } from "@airdesign/taste"
import { expect, it } from "vitest"

import { callTool, type Session } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"

const builds = { started: 0 }
callBudgetsFrom(() => ({
  building: () => {
    builds.started += 1
  },
  built: () => undefined,
}))

async function deck() {
  const host = memoryDecks(
    () => doom.doomFromTree({ theme: style("consulting")!.theme, slides: [{ children: [] }] }).doom,
  )
  let calls = 0
  const session: Session = { agent: "mangaka", mint: () => `mangaka-${String(++calls)}` }
  const call = (tool: string, args: Record<string, unknown>) => {
    session.once = `call-${String(++calls)}`
    return callTool(tool, args, session, host)
  }
  const made = await call("airdesign_execute", { script: 'createDeck({ style: "consulting" })' })
  const id = made.fields.deck
  const panel = await call("airdesign_execute", {
    deck: id,
    script:
      'insert({ kind: "frame", name: "Panel", parent: get().slides[0], box: { x: 20, y: 20, w: 400, h: 500 }, clip: true })',
  })
  return {
    insert: (props: string) => {
      builds.started = 0
      return call("airdesign_execute", {
        deck: id,
        script: `insert({ kind: "block", block: "character", parent: "${String(panel.fields.result)}", box: { x: 20, y: 25, w: 360, h: 475 }, ${props} })`,
      })
    },
    saved: () => [...host.decks.values()][0]!,
  }
}

const drawingOf = (fold: doom.Doom) => {
  const root = [...fold.nodes.values()].find((node) => doom.propOf(node, "origin")?.block === "character")!
  return doom.descendantsOf(fold, root.id).map((each) => [doom.propOf(each, "name"), doom.propOf(each, "geometry")])
}

const colour = `look: { name: "Hạ", hair: "ponytail", hairInk: "black", outfit: "coat" }, pose: "lunge", holding: { right: "katana" }, view: { turn: 70 }, shot: "knees", expression: "determined", light: "gate", fx: ["slash", "streak"]`

it("draws a colour character once when the agent gives its whole box", { timeout: 60_000 }, async () => {
  const on = await deck()
  const answer = await on.insert(colour)
  expect(answer.fields.ok, JSON.stringify(answer.fields)).toBe(true)
  expect(builds.started).toBe(1)
})

it("draws an ink character in a given box as the block draws at that size", { timeout: 60_000 }, async () => {
  const on = await deck()
  const ink = `look: { hair: "ponytail", outfit: "coat" }, pose: "walk", view: { turn: 30 }`
  const answer = await on.insert(ink)
  expect(answer.fields.ok, JSON.stringify(answer.fields)).toBe(true)
  expect(builds.started).toBe(1)
  const fold = on.saved()
  const { theme, size, values } = doom.deckOf(fold)
  const alone = block(
    "character",
    { look: { hair: "ponytail", outfit: "coat" }, pose: "walk", view: { turn: 30 } },
    { theme, size, values, room: { w: 360, h: 475 } },
  )
  const own = doom.doomFromTree({ theme, size, slides: [{ children: [alone] }] }).doom
  expect(drawingOf(fold)).toEqual(drawingOf(own))
})
