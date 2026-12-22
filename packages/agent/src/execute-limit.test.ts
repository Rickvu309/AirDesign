import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { describe, expect, it } from "vitest"

import { callTool, type DeckHost, type Session } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"

const start = () => doom.doomFromTree({ theme: testTheme, slides: [{ name: "Title", children: [] }] }).doom
const estimate = doom.measureWith({})

function agent() {
  const host: DeckHost = {
    ...memoryDecks(start),
    measure: async () => ({ measure: estimate, missing: new Map() }),
  }
  let minted = 0
  let calls = 0
  const session: Session = { agent: "aira", mint: () => `minted${String((minted += 1))}` }
  const call = async (name: string, args: unknown) => {
    session.once = `call${String((calls += 1))}`
    return callTool(`airdesign_${name}`, args, session, host)
  }
  const made = async () =>
    (await call("execute", { script: "createDeck()" })).fields as unknown as { deck: string; slides: string[] }
  return { call, made }
}

describe("what limit reads inside a script", () => {
  it("lists as many found lines as get asks for, past the 400 it lists by default, and refuses past 3,000", async () => {
    const by = agent()
    const { deck, slides } = await by.made()
    const lines = (limit: string) => `get({ find: "revenue"${limit} }).layers.split("\\n").length`
    const answer = await by.call("execute", {
      deck,
      script: `for (let i = 0; i < 450; i++) insert({ parent: "${slides[0]!}", kind: "text", text: "Revenue " + i, box: { x: 40 + (i % 30) * 60, y: 40 + Math.floor(i / 30) * 60, w: 50, h: 40 } })
        ;[get({ find: "revenue" }).found, ${lines("")}, ${lines(", limit: 450")}, ${lines(", limit: 2")}]`,
    })
    expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
    expect(answer.fields.result).toEqual([450, 400, 450, 2])
    const past = await by.call("execute", { deck, script: 'get({ find: "revenue", limit: 3_001 })' })
    expect(past.fields).toMatchObject({ ok: false, field: "limit" })
    expect(String(past.fields.note)).toContain("Give a whole number from 1 to 3,000, or leave limit out.")
  })

  it("lists as many of a layer's problems as get asks for, past the 10 it lists by default", async () => {
    const by = agent()
    const { deck, slides } = await by.made()
    const answer = await by.call("execute", {
      deck,
      script: `for (let i = 0; i < 12; i++) insert({ parent: "${slides[0]!}", kind: "shape", shape: "rect", box: { x: 2000, y: i * 80, w: 60, h: 60 } })
        ;[get({ target: "${slides[0]!}" }).problems.length, get({ target: "${slides[0]!}", limit: 12 }).problems.length]`,
    })
    expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
    expect(answer.fields.result).toEqual([10, 12])
  })

  it("returns up to 400,000 characters when an operation in the call was given limit, and cuts at 20,000 otherwise", async () => {
    const by = agent()
    const { deck } = await by.made()
    const long = '"x".repeat(30_000)'
    const plain = await by.call("execute", { deck, script: `get(); ${long}` })
    expect(String(plain.fields.result)).toHaveLength(20_001)
    expect(String(plain.fields.note)).toContain("The result was cut at 20,000 characters")
    const asked = await by.call("execute", { deck, script: `get({ limit: 1 }); ${long}` })
    expect(asked.fields.result).toBe("x".repeat(30_000))
    expect(String(asked.fields.note)).not.toContain("cut")
    const past = await by.call("execute", { deck, script: 'get({ limit: 1 }); "x".repeat(400_001)' })
    expect(String(past.fields.result)).toHaveLength(400_001)
    expect(String(past.fields.note)).toContain("The result was cut at 400,000 characters")
    const deckless = await by.call("execute", { script: `find({ query: "funnel", limit: 1 }); ${long}` })
    expect(deckless.fields.result).toBe("x".repeat(30_000))
  })
})
