import { createHash } from "node:crypto"
import { type DeckId, storedPicture } from "@airdesign/catalog"
import sharp from "sharp"
import { expect, it } from "vitest"
import { LocalOriginalStore } from "../platform/local-original-store.js"
import type { Sql } from "../platform/pool.js"
import { agentHost } from "./agent-host.js"

const mine = "a".repeat(32) as DeckId
const other = "b".repeat(32) as DeckId
const theirs = "d".repeat(32) as DeckId
const email = "maker@example.com"

const png = await sharp({ create: { width: 200, height: 100, channels: 3, background: { r: 0, g: 0, b: 0 } } })
  .png()
  .toBuffer()
const sha256 = storedPicture(createHash("sha256").update(png).digest("hex"))
const unknown = storedPicture("c".repeat(64))
const key = `media/maker/${mine}/${sha256}`

const db = {
  query: async (sql: string, values: readonly unknown[]) => {
    if (sql.includes("deck_role"))
      return { rows: [{ role: (values[0] === mine || values[0] === other) && values[1] === email ? "owner" : null }] }
    const held = (values[0] === mine || values[0] === theirs) && values[1] === sha256
    return { rows: held ? [{ key, bytes: png.byteLength, account: email, fits: true }] : [] }
  },
} as unknown as Sql

function host() {
  const originals = new LocalOriginalStore()
  originals.objects.set(key, new Uint8Array(png))
  return agentHost({ deck: db, email, originals } as unknown as Parameters<typeof agentHost>[0])
}

it("traces a picture stored in the agent's own deck into pixels that fit the asked square", async () => {
  const traced = await host().traceImage!(mine, sha256, 64)
  expect(traced).toMatchObject({ width: 64, height: 32 })
  if (!traced || typeof traced === "string") throw Error("expected pixels")
  expect(traced.rgba.byteLength).toBe(64 * 32 * 4)
  expect(traced.rgba[3]).toBe(255)
}, 60_000)

it("traces nothing for a picture only another of the agent's decks holds, a deck the agent cannot read, a name no deck holds, or a size outside 16 to 1,600", async () => {
  const traces = host()
  expect(await traces.traceImage!(other, sha256, 64)).toBeUndefined()
  expect(await traces.traceImage!(theirs, sha256, 64)).toBeUndefined()
  expect(await traces.traceImage!(mine, unknown, 64)).toBeUndefined()
  expect(await traces.traceImage!(mine, sha256, 8)).toBeUndefined()
  expect(await traces.traceImage!(mine, sha256, 1_601)).toBeUndefined()
}, 60_000)
