import { createHash, randomBytes } from "node:crypto"
import { type DeckId, deckRoutes } from "@airdesign/catalog"
import { wavFile } from "@airdesign/doom/testing"

import { createDoom } from "../doom/doom-deck.js"
import type { Answer, Person, SharingStack } from "./sharing-stack.js"

export const named = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex")

let made = 0

export const voice = () => {
  const bytes = wavFile({ seconds: 1 })
  bytes.set(Buffer.from(String((made += 1))), 60)
  return bytes
}

export function filmFiles(stack: () => SharingStack, owner: () => Person) {
  async function film(who = owner()): Promise<string> {
    const deck = `film${randomBytes(6).toString("hex")}`
    const made = await createDoom(stack().deck, { deck: deck as DeckId }, who.email, { product: "motion" })
    if (!made.ok) throw new Error(JSON.stringify(made))
    return deck
  }

  const ask = (deck: string, bytes: number, sha256: string, who = owner()) =>
    stack().post(deckRoutes.filmUpload.path, { deck, bytes, sha256 }, who)

  const keep = (deck: string, sha256: string, who = owner()) =>
    stack().post(deckRoutes.filmKeep.path, { deck, sha256 }, who)

  const rows = async (deck: string) =>
    (await stack().admin.query("select key, sha256, account, film from deck.media where deck = $1", [deck])).rows

  async function send(deck: string, bytes: Uint8Array, sha256 = named(bytes), who = owner()): Promise<Answer> {
    const signed = await ask(deck, bytes.length, sha256, who)
    if (signed.ok !== true) return signed
    stack().store.put(signed.url, bytes, signed.headers)
    return keep(deck, sha256, who)
  }

  const lastKey = () => [...stack().store.objects.keys()].at(-1) ?? ""

  async function arrived(deck: string, who = owner()) {
    const bytes = voice()
    const signed = await ask(deck, bytes.length, named(bytes), who)
    stack().store.put(signed.url, bytes, signed.headers)
    return { bytes, key: lastKey(), sha256: named(bytes) }
  }

  const bring = (deck: string, from: string, sha256s: readonly string[], who = owner()) =>
    stack().post(deckRoutes.filmBring.path, { deck, from, sha256s }, who)

  return { film, ask, keep, rows, send, lastKey, arrived, bring }
}
