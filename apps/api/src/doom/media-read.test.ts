import { createHash } from "node:crypto"
import { logoCorpus } from "@airdesign/doom/testing"
import { type DeckId, storedPicture } from "@airdesign/catalog"
import { expect, it } from "vitest"
import { LocalOriginalStore } from "../platform/local-original-store.js"
import type { Sql } from "../platform/pool.js"
import { storedMedia } from "./media.js"

const row = { key: "media/raw", bytes: 1 }
const db = { query: async () => ({ rows: [row] }) } as unknown as Sql

async function read(bytes: Uint8Array): Promise<string | undefined> {
  const store = new LocalOriginalStore()
  store.objects.set(row.key, bytes)
  const sha256 = storedPicture(createHash("sha256").update(bytes).digest("hex"))
  const served = await storedMedia(db, "deck" as DeckId, sha256, store)
  return served === undefined ? undefined : new TextDecoder().decode(served)
}

it("cleans an SVG stored raw before it leaves the server, and serves none that cannot be cleaned", async () => {
  const corpus = await logoCorpus()
  const bytesOf = (name: string) => corpus.find((file) => file.name === name)!.bytes
  for (const name of ["hostile-script-art.svg", "hostile-onload-art.svg", "hostile-foreign-object-art.svg"]) {
    const served = await read(bytesOf(name))
    expect(served).toContain("<svg")
    expect(served).not.toMatch(/<script|onload|foreignObject/i)
  }
  expect(await read(bytesOf("hostile-entity-art.svg"))).toBeUndefined()
  expect((await read(bytesOf("png-mark-1x1.png")))?.length).toBeGreaterThan(0)
})
