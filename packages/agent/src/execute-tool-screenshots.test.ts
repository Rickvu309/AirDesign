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

  it("takes up to the limit a screenshot asks for, past the 4 a call takes by default", async () => {
    const by = agent({ screenshots: async (_deck, _fold, slides) => new Map(slides.map((slide) => [slide, "QUFB"])) })
    const { deck } = await by.made()
    const six = (limit: string) =>
      `Array.from({ length: 6 }, () => insert({ kind: "slide" })).forEach((s) => screenshot({ target: s${limit} }))`
    const plain = await by.call("execute", { deck, script: six("") })
    expect(plain.fields.screenshots).toHaveLength(4)
    expect(String(plain.fields.note)).toContain("Screenshots of the first 4 slides asked for only.")
    const asked = await by.call("execute", { deck, script: six(", limit: 6") })
    expect(asked.fields.screenshots).toHaveLength(6)
    expect(asked.screenshots).toHaveLength(6)
    expect(String(asked.fields.note)).not.toContain("asked for only")
    const sized = await by.call("execute", { deck, script: six(", limit: 5, width: 640") })
    expect(sized.fields.screenshots).toHaveLength(5)
    const past = await by.call("execute", { deck, script: six(", limit: 11") })
    expect(past.fields).toMatchObject({ ok: false, field: "limit" })
    expect(String(past.fields.note)).toContain("Give a whole number from 1 to 10, or leave limit out.")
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

  it("asks for one picture width a call, the widest asked, 1280 when none is asked, and refuses one past the slide", async () => {
    const widths: (number | undefined)[] = []
    const by = agent({
      screenshots: async (_deck, _fold, slides, width) => {
        widths.push(width)
        return new Map(slides.map((slide) => [slide, "QUFB"]))
      },
    })
    const { deck, slides } = await by.made()
    const target = JSON.stringify(slides[0])
    await by.call("execute", { deck, script: `screenshot({ target: ${target} })` })
    await by.call("execute", {
      deck,
      script: `const s = insert({ kind: "slide" }); screenshot({ target: s, width: 640 }); screenshot({ target: ${target}, width: 1920 })`,
    })
    await by.call("execute", {
      deck,
      script: `screenshot({ target: ${target}, width: 640 }); screenshot({ target: ${target} })`,
    })
    expect(widths).toEqual([1280, 1920, 1280])
    const wide = await by.call("execute", { deck, script: `screenshot({ target: ${target}, width: 1921 })` })
    expect(wide.ok).toBe(false)
    expect(String(wide.fields.note)).toContain("from 320 to 1920, or leave width out for 1280")
  })
})
