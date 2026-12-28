import { describe, expect, it } from "vitest"

import type { DeckHost, PhotoAsk, PhotosFound } from "./deck-host.js"
import { callTool } from "./index.js"
import { evalDeck, evalTemplates } from "./testing/eval-deck.js"
import { memoryDecks } from "./testing/memory-decks.js"

const page = "https://cafe.example.com/"
const front = {
  number: 1,
  image: "https://cafe.example.com/front.jpg",
  width: 1600,
  height: 900,
  alt: "",
  credit: "From cafe.example.com",
  licence: "Not known",
  page,
}

async function run(script: string, found: PhotosFound, asked: PhotoAsk[] = []) {
  const photos: DeckHost["photos"] = async (ask) => {
    asked.push(ask)
    return found
  }
  const decks = { ...memoryDecks(evalDeck, new Map([["deck", evalDeck()]]), evalTemplates()), photos }
  const answer = await callTool(
    "airdesign_execute",
    { script, deck: "deck" },
    { agent: "aira", mint: () => "minted", once: "call" },
    decks,
  )
  return { ok: answer.ok, fields: answer.fields as Record<string, any> }
}

describe("photos({ page }) looks at the pictures of one web page", () => {
  it("needs no words, and says to place one only with the right to it", async () => {
    const asked: PhotoAsk[] = []
    const answer = await run(`photos({ page: "${page}" })`, { ok: true, photos: [front] }, asked)
    expect(asked).toEqual([{ query: "", page, from: undefined, orientation: undefined, count: 9 }])
    expect(answer.fields["result"].note).toContain("only when the site is the person's own")
  })

  it("brings the page's own words and look, with AirDesign's name for a typeface it has", async () => {
    const words = [{ part: "headline", text: "Coffee at noon" }] as const
    const fonts = [
      { part: "headline", family: "InterVariable", weight: "700" },
      { part: "text", family: "Cafe House", weight: "400" },
    ] as const
    const site = { name: "Cafe", words, fonts, colors: [], twoLooks: true }
    const { result } = (await run(`photos({ page: "${page}" }).site`, { ok: true, photos: [front], site })).fields
    expect(result).toMatchObject({ name: "Cafe", words, logo: "brand:cafe.example.com" })
    expect(result.fonts.map(({ font }: { font?: string }) => font)).toEqual(["Inter", undefined])
    expect(result.note).toContain("writes its words after it loads")
    expect(result.note).toContain("only one of them is here")
  })

  it("says so when the page shows no usable picture", async () => {
    const answer = await run(`photos({ page: "${page}" }).note`, { ok: true, photos: [] })
    expect(answer.fields["result"]).toContain("is 500 px or wider")
  })

  it("asks the person before it reads an address they did not give", async () => {
    const ask = { kind: "fetch", address: page, allow: `fetch:${page}` } as const
    const answer = await run(`photos({ page: "${page}" })`, { ok: false, refusal: "ask", ask })
    expect(answer.ok).toBe(false)
    expect(answer.fields).toMatchObject({ refusal: "person", field: "page", ask })
  })

  it.each([
    [`photos({ page: "${page}", from: "stock" })`, "from"],
    ["photos({ page: 4 })", "page"],
    ["photos({})", "query"],
  ])("refuses %s", async (script, field) => {
    const answer = await run(script, { ok: true, photos: [] })
    expect(answer.fields).toMatchObject({ refusal: "field", field })
  })
})
