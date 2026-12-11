import { createHash } from "node:crypto"
import { type DeckId, storedPicture } from "@airdesign/catalog"
import { logoCorpus } from "@airdesign/doom/testing"
import fc from "fast-check"
import { expect, it } from "vitest"

import { LocalOriginalStore } from "../platform/local-original-store.js"
import type { Sql } from "../platform/pool.js"
import { storedMedia, storedPixelSize } from "./media.js"

const digestOf = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex")

const readers = {
  storedMedia: (db: Sql, name: string, store: LocalOriginalStore) =>
    storedMedia(db, "deck" as DeckId, storedPicture(name), store, Number.POSITIVE_INFINITY),
  storedPixelSize: (db: Sql, name: string, store: LocalOriginalStore) =>
    storedPixelSize(db, "deck" as DeckId, storedPicture(name), store),
}

it("serves a stored picture by any reader only when its bytes hash to the name it is read by", async () => {
  const pictures = (await logoCorpus()).filter(({ name }) => name.endsWith(".png")).map(({ bytes }) => bytes)
  await fc.assert(
    fc.asyncProperty(
      fc.constantFrom(...pictures),
      fc.constantFrom(...pictures),
      fc.constantFrom(...(Object.keys(readers) as (keyof typeof readers)[])),
      fc.boolean(),
      fc.string({ minLength: 1, maxLength: 8 }),
      async (named, planted, reader, honest, salt) => {
        const name = honest
          ? digestOf(planted)
          : digestOf(new Uint8Array([...named, ...new TextEncoder().encode(salt)]))
        const store = new LocalOriginalStore()
        const row = { key: `media/${name}`, bytes: planted.byteLength }
        store.objects.set(row.key, planted)
        const db = { query: async () => ({ rows: [row] }) } as unknown as Sql
        const served = await readers[reader](db, name, store)
        if (honest) expect(served, `${reader} refused bytes that hash to their name`).toBeDefined()
        else
          expect(served ?? undefined, `${reader} served bytes stored under a name they do not hash to`).toBeUndefined()
      },
    ),
    { numRuns: 20 },
  )
})
