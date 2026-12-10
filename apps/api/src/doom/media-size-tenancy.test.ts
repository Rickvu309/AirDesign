import { createHash } from "node:crypto"
import { type DeckId, storedPicture } from "@airdesign/catalog"
import sharp from "sharp"
import { expect, it } from "vitest"
import { LocalOriginalStore } from "../platform/local-original-store.js"
import type { Sql } from "../platform/pool.js"
import { storedPixelSize } from "./media.js"

const png = await sharp({ create: { width: 1, height: 40, channels: 3, background: { r: 128, g: 128, b: 128 } } })
  .png()
  .toBuffer()
const sha256 = storedPicture(createHash("sha256").update(png).digest("hex"))
const rows = new Map([
  ["first", { key: "media/first-account/first/" + sha256, bytes: png.byteLength }],
  ["second", { key: "media/second-account/second/" + sha256, bytes: png.byteLength }],
])
const db = {
  query: async (_sql: string, values: readonly unknown[]) => ({ rows: [rows.get(String(values[0]))] }),
} as unknown as Sql

it("answers no size to a deck whose own stored picture is not there, though another deck's picture of that name was sized", async () => {
  const store = new LocalOriginalStore()
  store.objects.set(rows.get("first")!.key, new Uint8Array(png))
  store.objects.set(rows.get("second")!.key, new Uint8Array(Buffer.from("not the picture")))
  expect(await storedPixelSize(db, "first" as DeckId, sha256, store)).toMatchObject({ width: 1, height: 40 })
  expect(await storedPixelSize(db, "second" as DeckId, sha256, store)).toBeUndefined()
})
