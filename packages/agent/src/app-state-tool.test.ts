import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { expect, it } from "vitest"

import { callTool, type DeckHost } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"

it.each([
  ["deck", /^A deck is open in AirDesign\.$/],
  ["page", /^A page is open in AirDesign\. .*read `new-page`/],
] as const)("names the product and selection of the %s open in a tab", async (product, note) => {
  const size = { w: 1080, h: 1350, product }
  const open = doom.doomFromTree({ theme: testTheme, size, slides: [{ children: [] }] }).doom
  const decks = memoryDecks(() => open, new Map([["d1", open]]))
  const deck = [...decks.decks.keys()][0]!
  const selection = { slide: doom.slidesOf(open)[0]!.id, ids: [] }
  const host: DeckHost = { ...decks, openTab: () => ({ deck, selection }) }
  const { fields } = await callTool("airdesign_get_app_state", {}, { agent: "aira", mint: () => "m1" }, host)
  expect(fields).toMatchObject({
    openDeck: { deck: "d1", product, rev: open.rev, selection },
    note: expect.stringMatching(note),
  })
})
