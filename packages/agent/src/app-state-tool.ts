import { productNouns, productVersion, readAppState } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"

import { answered, hostRefused, refused, type Answer } from "./answer.js"
import { deckPage } from "./budget.js"
import type { DeckHost } from "./deck-host.js"
import { forAdmin, productNotes } from "./instructions.js"

export async function appStateTool(raw: unknown, host: DeckHost): Promise<Answer> {
  const parsed = readAppState(raw)
  if (!parsed.ok) return refused(parsed.refusal)
  const listed = await host.list(parsed.cursor, deckPage)
  if (!listed.ok) return hostRefused(listed)
  const decks = listed.decks.map(({ deck, name, product, rev, copiedFrom }) => ({
    deck,
    name,
    product,
    rev,
    ...(copiedFrom === undefined ? {} : { copiedFrom }),
  }))
  const tab = host.openTab?.()
  const opened = tab === undefined ? undefined : await host.open(tab.deck)
  const titles = [...decks.map(({ deck }) => deck), ...(opened?.ok === true ? [opened.deck] : [])]
  if (
    (await host.noteRead?.(titles, false).then(
      () => true,
      () => false,
    )) === false
  )
    return refused("store")
  const openDeck =
    opened?.ok === true && tab !== undefined
      ? {
          deck: opened.deck,
          name: doom.deckName(opened.fold),
          product: doom.deckProduct(opened.fold),
          rev: opened.rev,
          ...(tab.selection === undefined ? {} : { selection: tab.selection }),
        }
      : null
  const note =
    openDeck === null
      ? "No deck or page is open in AirDesign."
      : [`A ${productNouns[openDeck.product].file.one} is open in AirDesign.`, ...productNotes[openDeck.product]].join(
          " ",
        )
  return answered(forAdmin(note, host.admin !== undefined), {
    ok: true,
    decks,
    openDeck,
    version: productVersion,
    ...(listed.next === undefined ? {} : { next: listed.next }),
  })
}
