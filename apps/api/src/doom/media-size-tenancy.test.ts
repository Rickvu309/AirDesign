import type { DeckId } from "@airdesign/catalog"
import sharp from "sharp"
import { expect, it } from "vitest"
import { LocalOriginalStore } from "../platform/local-original-store.js"
import type { Sql } from "../platform/pool.js"
import { storedPixelSize } from "./media.js"

const sha256 = "c".repeat(64)
const rows = new Map([
  ["first", { key: "media/first-account/first/" + sha256, bytes: 1 }],
  ["second", { key: "media/second-account/second/" + sha256, bytes: 1 }],
])
const db = {
  query: async (_sql: string, values: readonly unknown[]) => ({ rows: [rows.get(String(values[0]))] }),
} as unknown as Sql

const png = (width: number, height: number) =>
  sharp({ create: { width, height, channels: 3, background: { r: 128, g: 128, b: 128 } } })
    .png()
    .toBuffer()

it("answers each deck the size of its own stored picture, though another deck holds one under the same name", async () => {
  const store = new LocalOriginalStore()
  store.objects.set(rows.get("first")!.key, new Uint8Array(await png(1, 40)))
  store.objects.set(rows.get("second")!.key, new Uint8Array(await png(40, 1)))
  expect(await storedPixelSize(db, "first" as DeckId, sha256, store)).toMatchObject({ width: 1, height: 40 })
  expect(await storedPixelSize(db, "second" as DeckId, sha256, store)).toMatchObject({ width: 40, height: 1 })
})
