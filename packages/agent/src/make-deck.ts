import { type Answer, hostRefused, refused, unadmitted } from "./answer.js"
import type { DeckHost, Opened } from "./deck-host.js"
import { firstName } from "./film-names.js"
import type { Creation } from "./operation.js"
import { templateImagesMissing, templateMissing } from "./template-ops.js"

async function create(creation: Creation, once: string, host: DeckHost) {
  const name = await firstName(creation, host)
  if (creation.from !== undefined) return host.createFromDeck(creation.from, name, once)
  if (creation.template === undefined)
    return host.create({ ...creation.start, ...(name === undefined ? {} : { name }) }, once)
  return host.createFromTemplate(creation.template, creation.start.name, once)
}

const copyRefused = {
  missing: "You can copy only a file this account owns, and this id names none.",
  images: "This file's pictures are missing, so no copy was made.",
} as const

export async function makeDeck(creation: Creation, once: string, host: DeckHost): Promise<Answer | Opened> {
  const refusal = await unadmitted(host, "deck")
  if (refusal !== undefined) return refusal
  const deck = await create(creation, once, host)
  const [field, notes] =
    creation.from === undefined
      ? (["template", { missing: templateMissing, images: templateImagesMissing }] as const)
      : (["from", copyRefused] as const)
  if (!deck.ok && (deck.refusal === "missing" || deck.refusal === "images"))
    return refused("field", { field, note: notes[deck.refusal] })
  if (!deck.ok) return hostRefused(deck)
  return deck
}
