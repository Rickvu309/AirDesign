import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { callTool, type DeckHost, type Session } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"
import { testTheme } from "@airdesign/doom/testing"

const start = () => doom.doomFromTree({ theme: testTheme, slides: [{ name: "Title", children: [] }] }).doom
const estimate = doom.measureWith({})

type Answer = Record<string, any>

function agent(more: Partial<DeckHost> = {}) {
  const host: DeckHost = {
    ...memoryDecks(start),
    measure: async () => ({ measure: estimate, missing: new Map() }),
    ...more,
  }
  let calls = 0
  const session: Session = { agent: "aira", mint: () => "minted" }
  const call = async (name: string, args: unknown) => {
    session.once = `call${String((calls += 1))}`
    const result = await callTool(`airdesign_${name}`, args, session, host)
    return { ...result, fields: result.fields as Answer }
  }
  const made = async () =>
    (await call("execute", { script: "createDeck()" })).fields as { deck: string; slides: string[] }
  return { call, made }
}

describe("screenshots in an execute answer", () => {
  it("says at once that no tab is open when none watches the deck", async () => {
    const by = agent({ screenshots: async () => "no painter" })
    const { deck, slides } = await by.made()
    const answer = await by.call("execute", { deck, script: `screenshot({ target: "${slides[0]!}" })` })
    expect(answer.ok).toBe(true)
    expect(String(answer.fields.note)).toContain("none is open")
    expect(answer.screenshots).toEqual([])
  })

  it("adds the open tab's screenshot of each slide asked for, once for the call", async () => {
    let asked = 0
    const by = agent({
      screenshots: async (_deck, _fold, slides) => {
        asked += 1
        return new Map(slides.map((slide) => [slide, "QUFB"]))
      },
    })
    const { deck, slides } = await by.made()
    const answer = await by.call("execute", {
      deck,
      script: `const s = insert({ kind: "slide" }); screenshot({ target: s }); screenshot({ target: "${slides[0]!}" }); screenshot({ target: s })`,
    })
    expect(asked).toBe(1)
    expect(answer.fields.screenshots).toHaveLength(2)
    expect(answer.fields).not.toHaveProperty("slide")
    expect(answer.screenshots).toEqual(["QUFB", "QUFB"])
  })

  it("paints no slide the same script removed, and says it is gone", async () => {
    const asked: string[] = []
    const by = agent({
      screenshots: async (_deck, _fold, slides) => {
        asked.push(...slides)
        return new Map(slides.map((slide) => [slide, "QUFB"]))
      },
    })
    const { deck, slides } = await by.made()
    const answer = await by.call("execute", {
      deck,
      script: `const s = insert({ kind: "slide" }); screenshot({ target: s }); screenshot({ target: "${slides[0]!}" }); remove({ target: s })`,
    })
    expect(asked).toEqual([slides[0]])
    expect(answer.fields.screenshots).toEqual([slides[0]])
    expect(answer.screenshots).toEqual(["QUFB"])
    expect(String(answer.fields.note)).toMatch(/No screenshot of \S+: it is no longer on the deck\./)
  })
})
