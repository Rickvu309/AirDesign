import { deckRoutes, doomRoutes } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import * as live from "@airdesign/live"
import { afterEach, expect, it, vi } from "vitest"
import { discardOpening, discardOpenings } from "./discard-opening"
import { forgetOpeningDeck, keepDraft, noteOpeningDeck, openingDecks } from "@/lib/first-request"

afterEach(() => {
  for (const deck of openingDecks()) forgetOpeningDeck(deck)
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

function files(revs: Readonly<Record<string, number>>, deletes = true) {
  const left = new Map(Object.entries(revs))
  const trashed: string[] = []
  vi.stubGlobal("fetch", async (path: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body)) as { deck?: string; decks?: string[] }
    const deck = String(body.deck)
    const rev = left.get(deck)
    if (path === deckRoutes.delete.path)
      return Response.json({ ok: true, deleted: deletes ? body.decks?.filter((each) => left.delete(each)) : [] })
    if (rev === undefined) return Response.json({ ok: false, refusal: "deck" })
    if (path === doomRoutes.open.path) {
      const fold = doom.foldToJson({ ...doom.emptyDoom, rev: doom.rev(rev) })
      return Response.json({ ok: true, deck, rev, fold, role: "owner" })
    }
    trashed.push(deck)
    return Response.json({ ok: true })
  })
  return { left, trashed }
}

it("trashes and deletes a blank opening deck, then forgets it", async () => {
  const { left, trashed } = files({ deck: 1 })
  noteOpeningDeck("deck")
  expect(await discardOpening("deck")).toBe("gone")
  expect(trashed).toEqual(["deck"])
  expect(left.size).toBe(0)
  expect(openingDecks()).toEqual([])
})

it("keeps the note when the deck is not there yet", async () => {
  files({})
  noteOpeningDeck("deck")
  expect(await discardOpening("deck")).toBe("unsure")
  expect(openingDecks()).toEqual(["deck"])
})

it("keeps the note when the delete does not include the deck", async () => {
  const { trashed } = files({ deck: 1 }, false)
  noteOpeningDeck("deck")
  expect(await discardOpening("deck")).toBe("unsure")
  expect(trashed).toEqual(["deck"])
  expect(openingDecks()).toEqual(["deck"])
})

it("keeps the note when the network fails", async () => {
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")))
  noteOpeningDeck("deck")
  expect(await discardOpening("deck")).toBe("unsure")
  expect(openingDecks()).toEqual(["deck"])
})

it("does not forget a different deck that is still opening", async () => {
  files({ deck: 1 })
  noteOpeningDeck("other")
  expect(await discardOpening("deck")).toBe("gone")
  expect(openingDecks()).toEqual(["other"])
})

it("keeps a file that was edited after it opened, and forgets it", async () => {
  const { left, trashed } = files({ deck: 2 })
  noteOpeningDeck("deck")
  expect(await discardOpening("deck")).toBe("edited")
  expect(trashed).toEqual([])
  expect([...left.keys()]).toEqual(["deck"])
  expect(openingDecks()).toEqual([])
})

it("keeps a blank file while words to Aira wait in it, and drops it once they are gone", async () => {
  const { left } = files({ deck: 1 })
  noteOpeningDeck("deck")
  keepDraft("deck", "A launch video for Umfell")
  expect([...(await discardOpenings())]).toEqual([])
  expect([...left.keys()]).toEqual(["deck"])
  keepDraft("deck", "")
  expect(await discardOpening("deck")).toBe("gone")
})

it("keeps a blank file somebody asked Aira about in another tab", async () => {
  const { trashed } = files({ deck: 1 })
  vi.spyOn(live, "readChats").mockResolvedValue([{ id: "a" }])
  noteOpeningDeck("deck")
  expect(await discardOpening("deck")).toBe("edited")
  expect(trashed).toEqual([])
  expect(openingDecks()).toEqual([])
})

it("drops every blank file left behind, and hides all but an edited one", async () => {
  const { left } = files({ blank: 1, edited: 3 })
  for (const deck of ["blank", "edited", "unmade"]) noteOpeningDeck(deck)
  expect([...(await discardOpenings())]).toEqual(["blank", "unmade"])
  expect([...left.keys()]).toEqual(["edited"])
  expect(openingDecks()).toEqual(["unmade"])
})
