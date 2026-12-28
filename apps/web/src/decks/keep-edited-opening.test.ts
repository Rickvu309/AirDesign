import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { createDoomDeck, memoryDoomRemote, memoryStorage } from "@airdesign/live"
import { afterEach, expect, it } from "vitest"
import { forgetOnceEdited, forgetOpeningDeck, noteOpeningDeck, openingDecks } from "@/lib/first-request"

afterEach(() => openingDecks().forEach(forgetOpeningDeck))

it("keeps a new film once it is edited, before the server has the edit", async () => {
  const blank = doom.doomFromTree({ theme: testTheme, name: "Blank", slides: [{ children: [] }] }).edit
  const remote = memoryDoomRemote(blank)
  const made = await createDoomDeck(remote, "film", { storage: memoryStorage(), start: { product: "motion" } })
  if (!made.ok) throw new Error(made.refusal)
  noteOpeningDeck("film")
  forgetOnceEdited(made.deck)
  await made.deck.sync()
  expect(openingDecks()).toEqual(["film"])
  remote.edit = () => Promise.reject(new TypeError("offline"))
  const node = doom.deckNode(made.deck.view())!.id
  expect(made.deck.push([{ node, prop: "name", value: "My launch" }]).ok).toBe(true)
  expect(openingDecks()).toEqual([])
})
