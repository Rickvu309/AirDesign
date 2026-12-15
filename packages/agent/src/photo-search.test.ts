import { describe, expect, it } from "vitest"

import { callTool, type DeckHost, type Session } from "./index.js"
import type { Photo, PhotoAsk, PhotosFound } from "./deck-host.js"
import { evalDeck, evalTemplates } from "./testing/eval-deck.js"
import { memoryDecks } from "./testing/memory-decks.js"

type Answer = Record<string, any>

const oak: Photo = {
  image: "https://images.pexels.com/photos/1571460/pexels-photo-1571460.jpeg?auto=compress&cs=tinysrgb&w=2400",
  width: 2400,
  height: 1600,
  alt: "Living room with an oak floor and a linen sofa",
  credit: "Photo by Vecislavas Popa on Pexels",
  page: "https://www.pexels.com/photo/1571460/",
}

function agent(photos?: DeckHost["photos"]) {
  const decks: DeckHost = {
    ...memoryDecks(evalDeck, new Map([["deck", evalDeck()]]), evalTemplates()),
    ...(photos === undefined ? {} : { photos }),
  }
  let calls = 0
  const session: Session = { agent: "aira", mint: () => `minted${String(calls)}` }
  return async (script: string, deck: string | undefined = "deck") => {
    session.once = `call${String((calls += 1))}`
    const result = await callTool(
      "airdesign_execute",
      deck === undefined ? { script } : { script, deck },
      session,
      decks,
    )
    return { ok: result.ok, fields: result.fields as Answer }
  }
}

const answering = (found: PhotosFound, asked: PhotoAsk[] = []) =>
  agent(async (ask) => {
    asked.push(ask)
    return found
  })

describe("photos() finds stock photos that carry their photographer's credit", () => {
  it("answers each photo with its link, size and credit, and asks for the count and orientation given", async () => {
    const asked: PhotoAsk[] = []
    const answer = await answering(
      { ok: true, photos: [oak, oak, oak] },
      asked,
    )('photos({ query: "  warm oak living room ", orientation: "landscape", count: 2 })')
    expect(answer.ok).toBe(true)
    expect(asked).toEqual([{ query: "warm oak living room", orientation: "landscape", count: 2 }])
    expect(answer.fields.result.photos).toEqual([oak, oak])
    expect(answer.fields.result.note).toContain("print its credit as the slide's source line")
    expect(answer.fields.note).toBe("Nothing changed: the script only read the deck.")
  })

  it("works with no deck open, and asks for six photos by default", async () => {
    const asked: PhotoAsk[] = []
    const answer = await answering({ ok: true, photos: [] }, asked)('photos({ query: "terrazzo" })', undefined)
    expect(answer.ok).toBe(true)
    expect(asked).toEqual([{ query: "terrazzo", orientation: undefined, count: 6 }])
    expect(answer.fields.result.note).toContain("No photo matched")
  })

  it("places a found photo as a picture fill with its credit printed below it", async () => {
    const execute = answering({ ok: true, photos: [oak] })
    const answer = await execute(
      [
        'const [photo] = photos({ query: "oak living room" }).photos',
        "const slide = get().slides[0]",
        'insert({ parent: slide, kind: "picture", fill: { image: photo.image }, fit: "fill", box: { x: 80, y: 80, w: 960, h: 640 } })',
        'insert({ parent: slide, kind: "text", text: photo.credit, box: { x: 80, y: 740, w: 960, h: 40 } })',
        "get({ find: photo.credit }).layers",
      ].join("\n"),
    )
    expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
    expect(String(answer.fields.result)).toContain("Photo by Vecislavas Popa on Pexels")
  })

  it("says plainly that photo search is not set up when the server has no key", async () => {
    const answer = await agent()('photos({ query: "oak kitchen" })')
    expect(answer.fields).toMatchObject({ ok: false, refusal: "setup" })
    expect(answer.fields.note).toContain("Photo search is not set up on this server: it needs PEXELS_API_KEY.")
    expect(answer.fields.note).toContain("uploadLink()")
  })

  it("names Pexels' hourly limit, too many searches in one call and a server that did not answer, each with what to do", async () => {
    const limit = await answering({ ok: false, refusal: "limit" })('photos({ query: "oak" })')
    expect(limit.fields).toMatchObject({ ok: false, refusal: "limit" })
    expect(limit.fields.note).toContain("Try again later")
    const server = await answering({ ok: false, refusal: "server" })('photos({ query: "oak" })')
    expect(server.fields).toMatchObject({ ok: false, refusal: "server" })
    expect(server.fields.note).toContain("Send the call again")
    const many = await answering({ ok: false, refusal: "many" })('photos({ query: "oak" })')
    expect(many.fields).toMatchObject({ ok: false, refusal: "many" })
    expect(many.fields.note).toContain("search again in another call")
  })

  it.each([
    ["photos({})", "query", "Give the words to look for"],
    ['photos({ query: "   " })', "query", "Give the words to look for"],
    [`photos({ query: "${"a".repeat(101)}" })`, "query", "up to 100 characters"],
    ['photos({ query: "oak", orientation: "wide" })', "orientation", "Name landscape, portrait, square"],
    ['photos({ query: "oak", count: 9 })', "count", "from 1 to 8"],
    ['photos({ query: "oak", count: 1.5 })', "count", "from 1 to 8"],
    ['photos({ query: "oak", size: "large" })', "size", "Its fields: query, orientation, count."],
  ])("refuses %s naming the field and its fix", async (script, field, fix) => {
    const asked: PhotoAsk[] = []
    const answer = await answering({ ok: true, photos: [oak] }, asked)(script)
    expect(answer.fields).toMatchObject({ ok: false, refusal: "field", field })
    expect(answer.fields.note).toContain(fix)
    expect(asked).toEqual([])
  })
})
