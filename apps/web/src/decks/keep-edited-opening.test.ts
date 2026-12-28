import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { createDoomDeck, memoryDoomRemote, memoryStorage, openDoomDeck } from "@airdesign/live"
import { afterEach, expect, it } from "vitest"
import { forgetOnceEdited, forgetOpeningDeck, noteOpeningDeck, openingDecks } from "@/lib/first-request"

afterEach(() => openingDecks().forEach(forgetOpeningDeck))

it.each([["made"], ["opened again"]])(
  "keeps a blank film that was just %s once it is edited, before the server has the edit",
  async (way) => {
    const blank = doom.doomFromTree({ theme: testTheme, name: "Blank", slides: [{ children: [] }] }).edit
    const remote = memoryDoomRemote(blank)
    const kept = { storage: memoryStorage() }
    const made = await createDoomDeck(remote, "film", { ...kept, start: { product: "motion" } })
    const file = way === "made" ? made : await openDoomDeck(remote, "film", kept)
    if (!file.ok) throw new Error(file.refusal)
    noteOpeningDeck("film")
    forgetOnceEdited(file.deck)
    await file.deck.sync()
    expect(openingDecks()).toEqual(["film"])
    remote.edit = () => Promise.reject(new TypeError("offline"))
    const node = doom.deckNode(file.deck.view())!.id
    expect(file.deck.push([{ node, prop: "name", value: "My launch" }]).ok).toBe(true)
    expect(openingDecks()).toEqual([])
  },
)
