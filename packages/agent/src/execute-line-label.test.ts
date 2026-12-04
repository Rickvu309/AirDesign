import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { describe, expect, it } from "vitest"

import { callTool, type DeckHost, type Session } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"

const start = () => doom.doomFromTree({ theme: testTheme, slides: [{ name: "Title", children: [] }] }).doom
const estimate = doom.measureWith({})

function agent() {
  const decks = memoryDecks(start)
  const host: DeckHost = { ...decks, measure: async () => ({ measure: estimate, missing: new Map() }) }
  let calls = 0
  const session: Session = { agent: "aira", mint: () => `minted${String((calls += 1))}` }
  const call = async (name: string, args: unknown) => {
    session.once = `call${String((calls += 1))}`
    const result = await callTool(`airdesign_${name}`, args, session, host)
    return { ...result, fields: result.fields as Record<string, any> }
  }
  const made = async () =>
    (await call("execute", { script: "createDeck()" })).fields as { deck: string; slides: string[] }
  return { call, made }
}

describe("a connector label written by a script", () => {
  it("lands with insert, changes with update, reads back with get, and names a card it covers", async () => {
    const by = agent()
    const { deck } = await by.made()
    const answer = await by.call("execute", {
      deck,
      script: `
        const s = insert({ kind: "slide" })
        const zone = insert({ parent: s, kind: "frame", box: { x: 40, y: 40, w: 1200, h: 600 }, stroke: "accent1" })
        const card = (x) => insert({ parent: zone, kind: "frame", box: { x, y: 200, w: 240, h: 120 }, fill: "background2" })
        const web = card(60)
        const queue = card(360)
        const link = insert({ parent: s, kind: "line", from: { layer: web, side: "right" }, to: { layer: queue, side: "left" }, text: "SQS async" })
        const covered = get({ target: s }).problems.filter((p) => p.code === "overlap").map((p) => [p.node === link, p.note.includes(web)])
        update({ target: queue, box: { x: 700 } })
        const clear = get({ target: s }).problems.filter((p) => p.code === "overlap").length
        update({ target: link, text: "HTTPS" })
        ;[covered, clear, get({ target: link }).nodes[0].text]
      `,
    })
    expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
    expect(answer.fields.result).toEqual([[[true, true]], 0, "HTTPS"])
  })
})
