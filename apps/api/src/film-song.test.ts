import { createHash, randomBytes } from "node:crypto"
import { type DeckId, storedPicture } from "@airdesign/catalog"
import { movieFile, wavFile } from "@airdesign/doom/testing"
import { afterAll, beforeAll, expect, it } from "vitest"

import { createDoom } from "./doom/doom-deck.js"
import { songKept } from "./doom/film-song.js"
import { type Person, type SharingStack, sharingStack } from "./testing/sharing-stack.js"

let stack: SharingStack
let owner: Person

beforeAll(async () => {
  stack = await sharingStack()
  owner = await stack.person("singer")
})

afterAll(async () => {
  await stack.close()
})

async function sent(bytes: Uint8Array, product: "motion" | "deck" = "motion") {
  const deck = `song${randomBytes(6).toString("hex")}` as DeckId
  expect(await createDoom(stack.deck, { deck }, owner.email, { product })).toMatchObject({ ok: true })
  const visit = { db: stack.deck, email: owner.email, store: stack.store, stores: Number.POSITIVE_INFINITY }
  const sha256 = storedPicture(createHash("sha256").update(bytes).digest("hex"))
  const ask = () => songKept(visit, deck, { sha256, bytes: bytes.length })
  const first = await ask()
  if (!("send" in first)) return first
  stack.store.put(first.send.url, bytes, first.send.headers)
  return ask()
}

it("asks for a song, and knows its length once it is there", async () => {
  expect(await sent(wavFile({ seconds: 3 }))).toEqual({ ok: true, seconds: 3 })
})

it.each([
  ["a recording", () => movieFile([{ role: "vide", codec: "avc1", seconds: 4 }]), "type", "MP3"],
  ["what is not a sound", () => new Uint8Array(400).fill(7), "type", "MP3"],
  [
    "a recording of more than a minute",
    () => movieFile([{ role: "vide", codec: "avc1", seconds: 80 }]),
    "length",
    "MP3",
  ],
  ["more than 10 minutes", () => wavFile({ seconds: 700 }), "length", "10 minutes"],
])("refuses %s, and says what to do", async (_, bytes, refusal, note) => {
  expect(await sent(bytes())).toMatchObject({ ok: false, refusal, note: expect.stringContaining(note) })
})

it("refuses a song over 25 MB before it is sent", async () => {
  const visit = { db: stack.deck, email: owner.email, store: stack.store, stores: Number.POSITIVE_INFINITY }
  const deck = `song${randomBytes(6).toString("hex")}` as DeckId
  await createDoom(stack.deck, { deck }, owner.email, { product: "motion" })
  const asked = { sha256: storedPicture("0f".repeat(32)), bytes: 30_000_000 }
  expect(await songKept(visit, deck, asked)).toMatchObject({ ok: false, refusal: "size" })
})

it("takes a song only into a film", async () => {
  expect(await sent(wavFile({ seconds: 1 }), "deck")).toMatchObject({ ok: false, refusal: "deck" })
})
