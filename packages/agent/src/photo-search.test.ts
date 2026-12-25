import { describe, expect, it } from "vitest"

import { callTool, type DeckHost, type Session } from "./index.js"
import { iconStyles } from "./deck-host.js"
import type { Photo, PhotoAsk, PhotosFound } from "./deck-host.js"
import { evalDeck, evalTemplates } from "./testing/eval-deck.js"
import { memoryDecks } from "./testing/memory-decks.js"

type Answer = Record<string, any>

const oak: Photo = {
  number: 1,
  image: "https://images.pexels.com/photos/1571460/pexels-photo-1571460.jpeg?auto=compress&cs=tinysrgb&w=2400",
  width: 2400,
  height: 1600,
  alt: "Living room with an oak floor and a linen sofa",
  credit: "Photo by Vecislavas Popa on Pexels",
  licence: "Pexels licence",
  page: "https://www.pexels.com/photo/1571460/",
}

function agent(photos?: DeckHost["photos"]) {
  const decks: DeckHost = {
    ...memoryDecks(evalDeck, new Map([["deck", evalDeck()]]), evalTemplates()),
    ...(photos === undefined ? {} : { photos }),
  }
  let calls = 0
  const session: Session = { agent: "aira", mint: () => `minted${String(calls)}` }
  return async (script: string, deck: string | null = "deck") => {
    session.once = `call${String((calls += 1))}`
    const result = await callTool("airdesign_execute", deck === null ? { script } : { script, deck }, session, decks)
    return { ok: result.ok, fields: result.fields as Answer, screenshots: result.screenshots }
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
      { ok: true, from: "stock", photos: [oak, oak, oak] },
      asked,
    )('photos({ query: "  warm oak living room ", orientation: "landscape", count: 2 })')
    expect(answer.ok).toBe(true)
    expect(asked).toEqual([{ query: "warm oak living room", from: undefined, orientation: "landscape", count: 2 }])
    expect(answer.fields.result.photos).toEqual([oak, oak])
    expect(answer.fields.result.note).toContain("print its credit small")
    expect(answer.fields.note).toBe("The script did not change the deck.")
  })

  it("works with no deck open, and asks for nine photos by default", async () => {
    const asked: PhotoAsk[] = []
    const answer = await answering({ ok: true, from: "stock", photos: [] }, asked)(
      'photos({ query: "terrazzo" })',
      null,
    )
    expect(answer.ok).toBe(true)
    expect(asked).toEqual([{ query: "terrazzo", from: undefined, orientation: undefined, count: 9 }])
    expect(answer.fields.result.note).toContain("Nothing matched")
  })

  it("places a found photo as a picture fill with its credit printed below it", async () => {
    const execute = answering({ ok: true, from: "stock", photos: [oak] })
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

  it("asks one named source, and names the others when stock photos are not set up", async () => {
    const asked: PhotoAsk[] = []
    await answering({ ok: true, from: "art", photos: [oak] }, asked)('photos({ query: "indigo waves", from: "art" })')
    expect(asked[0]?.from).toBe("art")
    const answer = await answering({ ok: false, refusal: "setup" })('photos({ query: "oak", from: "stock" })')
    expect(answer.fields.result).toMatchObject({ photos: [], refusal: "setup" })
    expect(answer.fields.result.note).toContain("Leave from out, or name another")
  })

  it("says how to place an icon, with one style for the whole deck", async () => {
    const asked: PhotoAsk[] = []
    const answer = await answering(
      { ok: true, from: "icon", photos: [oak] },
      asked,
    )('photos({ query: "shield", from: "icon", style: "clay" }).note')
    expect(asked[0]?.style).toBe("clay")
    expect(answer.fields.result).toContain("Pick one style")
    expect(answer.fields.result).not.toContain("print its credit")
  })

  it("shows every icon style when none is named, and keeps the edges of a drawing", async () => {
    const asked: PhotoAsk[] = []
    await answering({ ok: true, from: "icon", photos: [oak] }, asked)('photos({ query: "shield", from: "icon" })')
    expect(asked[0]?.count).toBe(iconStyles.length)
    const map = await answering({ ok: true, from: "drawing", photos: [oak] })(
      'photos({ query: "vietnam map", from: "drawing" }).note',
    )
    expect(map.fields.result).toContain('fit: "fit"')
  })

  it("shows the sheet of what it found, with a deck, without one, and after createDeck", async () => {
    const found: PhotosFound = { ok: true, from: "world", photos: [oak], sheet: "c2hlZXQ=" }
    const search = 'const found = photos({ query: "oak" }); found.note'
    for (const [script, deck] of [
      [search, "deck"],
      [search, null],
      [`createDeck({ name: "Oak" }); ${search}`, null],
    ] as const) {
      const answer = await answering(found)(script, deck)
      expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
      expect(answer.screenshots).toEqual(["c2hlZXQ="])
    }
  })

  it("names a source's limit, too many searches in one call and a server that did not answer, each with what to do", async () => {
    for (const [refusal, does] of [
      ["limit", "try again later"],
      ["server", "Send the call again"],
      ["many", "search again in another call"],
    ] as const) {
      const answer = await answering({ ok: false, refusal })('photos({ query: "oak" })')
      expect(answer.ok).toBe(true)
      expect(answer.fields.result).toMatchObject({ photos: [], refusal })
      expect(answer.fields.result.note).toContain(does)
    }
  })

  it("keeps what one source found, and the script's edits, when the next source is busy", async () => {
    const execute = agent(async ({ from }) =>
      from === "art" ? { ok: true, from: "art", photos: [oak], sheet: "c2hlZXQ=" } : { ok: false, refusal: "limit" },
    )
    const answer = await execute(
      [
        'const art = photos({ query: "waves", from: "art" })',
        'const world = photos({ query: "waves", from: "world" })',
        'insert({ parent: get().slides[0], kind: "text", text: "Waves", box: { x: 80, y: 80, w: 400, h: 80 } })',
        "const counts = [art.photos.length, world.photos.length]; counts",
      ].join("\n"),
    )
    expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
    expect(answer.fields.result).toEqual([1, 0])
    expect(answer.screenshots[0]).toBe("c2hlZXQ=")
  })

  it.each([
    ["photos({})", "query", "Give the words to look for"],
    ['photos({ query: "   " })', "query", "Give the words to look for"],
    [`photos({ query: "${"a".repeat(101)}" })`, "query", "up to 100 characters"],
    ['photos({ query: "oak", orientation: "wide" })', "orientation", "Name landscape, portrait, square"],
    ['photos({ query: "oak", count: 13 })', "count", "from 1 to 12"],
    ['photos({ query: "oak", count: 1.5 })', "count", "from 1 to 12"],
    [
      'photos({ query: "oak", size: "large" })',
      "size",
      "Its fields: query, from, page, style, colors, orientation, count.",
    ],
    ['photos({ query: "oak", from: "icon", style: "neon" })', "style", "name clay, 3d"],
    ['photos({ query: "oak", from: "art", style: "clay" })', "style", "only"],
    ['photos({ query: "oak", from: "flickr" })', "from", "museums"],
  ])("refuses %s naming the field and its fix", async (script, field, fix) => {
    const asked: PhotoAsk[] = []
    const answer = await answering({ ok: true, from: "stock", photos: [oak] }, asked)(script)
    expect(answer.fields).toMatchObject({ ok: false, refusal: "field", field })
    expect(answer.fields.note).toContain(fix)
    expect(asked).toEqual([])
  })
})
