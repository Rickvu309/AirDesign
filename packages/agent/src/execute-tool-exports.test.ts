import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { describe, expect, it } from "vitest"

import { callTool, type DeckHost, type Session } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"

const start = () =>
  doom.doomFromTree({
    theme: testTheme,
    slides: [
      { name: "Title", children: [] },
      { name: "Plan", children: [] },
      { name: "Spare", children: [] },
    ],
  }).doom
const estimate = doom.measureWith({})

type Answer = Record<string, any>
type Asked = { readonly format: string; readonly slides: readonly string[]; readonly names: readonly string[] }

function agent(exporting = true) {
  const asked: Asked[] = []
  const exportDeck: DeckHost["exportDeck"] = async (_deck, fold, { format, slides }) => {
    asked.push({ format, slides, names: slides.map((slide) => fold.nodes.get(slide)?.name ?? "") })
    return {
      ok: true,
      url: `https://files.example/${String(asked.length)}`,
      expires: "2026-12-22T10:15:00.000Z",
      file: `Deck.${format}`,
      bytes: 100,
    }
  }
  const host: DeckHost = {
    ...memoryDecks(start),
    measure: async () => ({ measure: estimate, missing: new Map() }),
    ...(exporting ? { exportDeck } : {}),
  }
  let calls = 0
  const session: Session = { agent: "aira", mint: () => "minted" }
  const call = async (script: string, deck?: string) => {
    session.once = `call${String((calls += 1))}`
    const result = await callTool(
      "airdesign_execute",
      deck === undefined ? { script } : { deck, script },
      session,
      host,
    )
    return result.fields as Answer
  }
  const made = async () => (await call("createDeck()")) as { deck: string; slides: string[] }
  return { call, made, asked }
}

describe("an export in an execute answer", () => {
  it("links the deck as it stands once the script's edit landed", async () => {
    const by = agent()
    const { deck, slides } = await by.made()
    const answer = await by.call(
      `update({ target: "${slides[0]!}", name: "Renamed" }); exportDeck({ format: "pdf" })`,
      deck,
    )
    expect(answer.ok).toBe(true)
    expect(by.asked).toEqual([{ format: "pdf", slides, names: ["Renamed", "Plan", "Spare"] }])
    expect(answer.exports).toEqual([
      {
        format: "pdf",
        url: "https://files.example/1",
        expires: "2026-12-22T10:15:00.000Z",
        file: "Deck.pdf",
        slides,
        bytes: 100,
      },
    ])
    expect(String(answer.note)).toContain("before its link expires")
  })

  it("leaves skipped slides out of a whole-deck PDF or PNG, and keeps them in a PPTX", async () => {
    const by = agent()
    const { deck, slides } = await by.made()
    await by.call(`update({ target: "${slides[1]!}", skipped: true })`, deck)
    const answer = await by.call(
      `exportDeck({ format: "pdf" }); exportDeck({ format: "png" }); exportDeck({ format: "pptx" })`,
      deck,
    )
    const kept = [slides[0], slides[2]]
    expect(by.asked.map(({ format, slides }) => [format, slides])).toEqual([
      ["pdf", kept],
      ["png", kept],
      ["pptx", slides],
    ])
    expect(answer.exports.map((each: Answer) => each.slides)).toEqual([kept, kept, slides])
    expect(String(answer.note)).toContain("a zip with one PNG per slide")
  })

  it("exports the slides it names in deck order, and says which one the script removed", async () => {
    const by = agent()
    const { deck, slides } = await by.made()
    const answer = await by.call(
      `exportDeck({ format: "png", slides: ["${slides[2]!}", "${slides[0]!}"] }); remove({ target: "${slides[0]!}" })`,
      deck,
    )
    expect(by.asked.map(({ slides }) => slides)).toEqual([[slides[2]]])
    expect(String(answer.note)).toContain(`No ${slides[0]!} in the png export: it is no longer on the deck.`)
    expect(String(answer.note)).not.toContain("a zip")
  })

  it("refuses a format it does not make, and an id that is not a slide on the deck", async () => {
    const by = agent()
    const { deck, slides } = await by.made()
    const layer = (await by.call(`insert({ parent: "${slides[0]!}", kind: "text", text: "Hi" })`, deck)).result
    for (const script of [
      `exportDeck({ format: "docx" })`,
      "exportDeck({})",
      `exportDeck({ format: "pdf", slides: "${slides[0]!}" })`,
      `exportDeck({ format: "pdf", slides: [] })`,
      `exportDeck({ format: "pdf", slides: ["${String(layer)}"] })`,
    ])
      expect(await by.call(script, deck), script).toMatchObject({ ok: false, refusal: "field", verb: "exportDeck" })
    expect(await by.call(`exportDeck({ format: "pdf", slides: ["nowhere"] })`, deck)).toMatchObject({
      ok: false,
      refusal: "dead",
    })
    expect(by.asked).toEqual([])
  })

  it("makes three exports a call, and says to ask for the rest in another", async () => {
    const by = agent()
    const { deck, slides } = await by.made()
    const answer = await by.call(
      slides.map((slide) => `exportDeck({ format: "pdf", slides: ["${slide}"] })`).join("; ") +
        `; exportDeck({ format: "pptx" })`,
      deck,
    )
    expect(by.asked).toHaveLength(3)
    expect(answer.exports).toHaveLength(3)
    expect(String(answer.note)).toContain("Exports of the first 3 asks only. Ask for the rest in another call.")
  })

  it("says a server that cannot export made no file, and still answers the call", async () => {
    const by = agent(false)
    const { deck } = await by.made()
    const answer = await by.call(`exportDeck({ format: "pdf" })`, deck)
    expect(answer.ok).toBe(true)
    expect(answer).not.toHaveProperty("exports")
    expect(String(answer.note)).toContain("No export: this server cannot export decks.")
  })
})
