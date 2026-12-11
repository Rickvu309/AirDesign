import type { DeckId } from "@airdesign/catalog"
import type * as doom from "@airdesign/doom"

import { refused, type Answer } from "./answer.js"
import type { Crossing, DeckHost } from "./deck-host.js"
import { fetchedAddresses, type NamedImage } from "./named-image.js"

const personCopies =
  "This writes words read from another deck into a deck more people can see. Only the person can allow that, and nothing landed: tell them what you would copy and where."

export function fetchedOf(found: ReadonlyMap<string, NamedImage>): { readonly fetched?: readonly string[] } {
  const fetched = fetchedAddresses(found.values())
  return fetched.length === 0 ? {} : { fetched }
}

export const withFetched = (answer: Answer, found: ReadonlyMap<string, NamedImage>): Answer => ({
  ...answer,
  fields: { ...answer.fields, ...fetchedOf(found) },
})

export const noted = (host: DeckHost, deck: DeckId): Promise<boolean> =>
  (host.noteRead?.([deck], true) ?? Promise.resolve()).then(
    () => true,
    () => false,
  )

export async function crossed(
  host: DeckHost,
  deck: DeckId,
  edit: doom.Edit | undefined,
  found: ReadonlyMap<string, NamedImage>,
): Promise<Crossing | Answer> {
  if (edit === undefined || host.crossing === undefined) return {}
  const crossing = await host.crossing(deck, edit).catch(() => null)
  if (crossing === null) return refused("store")
  if ("hold" in crossing) return refused("person", { ask: crossing.hold, note: personCopies, ...fetchedOf(found) })
  return crossing
}

export async function marked(crossing: Crossing, landed: { readonly unchanged?: true } | undefined): Promise<void> {
  if (landed === undefined || landed.unchanged === true || !("mark" in crossing)) return
  await crossing.mark?.().catch(() => undefined)
}
