import { createHash } from "node:crypto"
import { type DeckId, storedPicture } from "@airdesign/catalog"
import sharp from "sharp"
import { afterAll, expect, it } from "vitest"
import { pictureLimits, ServerPictures } from "../picture/server-pictures.js"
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
const halves = await sharp({ create: { width: 200, height: 100, channels: 3, background: { r: 0, g: 0, b: 0 } } })
  .composite([
    {
      input: { create: { width: 100, height: 100, channels: 3, background: { r: 255, g: 255, b: 255 } } },
      left: 100,
      top: 0,
    },
  ])
  .png()
  .toBuffer()
const turned = await sharp({ create: { width: 60, height: 20, channels: 3, background: { r: 0, g: 0, b: 0 } } })
  .composite([
    {
      input: { create: { width: 30, height: 20, channels: 3, background: { r: 255, g: 255, b: 255 } } },
      left: 0,
      top: 0,
    },
  ])
  .jpeg({ quality: 100 })
  .withMetadata({ orientation: 6 })
  .toBuffer()
const named = (bytes: Buffer) => storedPicture(createHash("sha256").update(bytes).digest("hex"))
const sha256 = named(png)
const halved = named(halves)
const rotated = named(turned)
const unknown = storedPicture("c".repeat(64))
const pictures = new Map<string, Uint8Array>([
  [sha256, png],
  [halved, halves],
  [rotated, turned],
])
const keyOf = (hash: unknown) => `media/maker/${mine}/${String(hash)}`

const db = {
  query: async (sql: string, values: readonly unknown[]) => {
    if (sql.includes("deck_role"))
      return { rows: [{ role: (values[0] === mine || values[0] === other) && values[1] === email ? "owner" : null }] }
    const picture = pictures.get(String(values[1]))
    const held = (values[0] === mine || values[0] === theirs) && picture !== undefined
    return { rows: held ? [{ key: keyOf(values[1]), bytes: picture.byteLength, account: email, fits: true }] : [] }
  },
} as unknown as Sql

const painter = new ServerPictures(pictureLimits)
afterAll(async () => painter.close())

function host() {
  const originals = new LocalOriginalStore()
  for (const [hash, bytes] of pictures) originals.objects.set(keyOf(hash), new Uint8Array(bytes))
  return agentHost({ deck: db, email, originals, screenshots: { pictures: painter } } as unknown as Parameters<
    typeof agentHost
  >[0])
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

const shade = (rgba: Uint8Array) => {
  let sum = 0
  for (let at = 0; at < rgba.length; at += 4) sum += rgba[at]!
  return sum / (rgba.length / 4)
}

it("traces only the asked panel of a picture, scaled after the cut to fit the asked square", async () => {
  const traces = host()
  const white = await traces.traceImage!(mine, halved, 64, { x: 100, y: 0, w: 100, h: 100 })
  const black = await traces.traceImage!(mine, halved, 64, { x: 0, y: 0, w: 100, h: 100 })
  const corner = await traces.traceImage!(mine, halved, 40, { x: 190, y: 90, w: 10, h: 10 })
  if (!white || typeof white === "string" || !black || typeof black === "string") throw Error("expected pixels")
  if (!corner || typeof corner === "string") throw Error("expected pixels")
  expect([white.width, white.height, black.width, black.height]).toEqual([64, 64, 64, 64])
  expect(shade(white.rgba)).toBe(255)
  expect(shade(black.rgba)).toBe(0)
  expect([corner.width, corner.height, shade(corner.rgba)]).toEqual([40, 40, 255])
}, 60_000)

it("cuts a panel from the picture as a person sees it, turned by its orientation", async () => {
  const traces = host()
  const top = await traces.traceImage!(mine, rotated, 30, { x: 0, y: 0, w: 20, h: 30 })
  const bottom = await traces.traceImage!(mine, rotated, 30, { x: 0, y: 30, w: 20, h: 30 })
  if (!top || typeof top === "string" || !bottom || typeof bottom === "string") throw Error("expected pixels")
  expect([top.width, top.height]).toEqual([20, 30])
  expect(shade(top.rgba)).toBeGreaterThan(240)
  expect(shade(bottom.rgba)).toBeLessThan(15)
  expect(await traces.traceImage!(mine, rotated, 30, { x: 0, y: 0, w: 60, h: 20 })).toBeUndefined()
}, 60_000)

it("tells an agent the size of a turned photo as a person sees it", async () => {
  const images = await host().images!(mine, [rotated, sha256])
  expect(images.get(rotated)).toMatchObject({ ok: true, width: 20, height: 60 })
  expect(images.get(sha256)).toMatchObject({ ok: true, width: 200, height: 100 })
})

it("traces nothing for a panel outside the picture or not whole pixels, the same answer as a picture it cannot read", async () => {
  const traces = host()
  const panels = [
    { x: 101, y: 0, w: 100, h: 100 },
    { x: 0, y: 1, w: 200, h: 100 },
    { x: 200, y: 0, w: 1, h: 1 },
    { x: -1, y: 0, w: 10, h: 10 },
    { x: 0, y: 0, w: 0, h: 10 },
    { x: 0, y: 0, w: 10.5, h: 10 },
    { x: Number.NaN, y: 0, w: 10, h: 10 },
    { x: 0, y: 0, w: Number.POSITIVE_INFINITY, h: 10 },
    { x: 2 ** 53, y: 0, w: 10, h: 10 },
  ]
  for (const panel of panels) expect(await traces.traceImage!(mine, halved, 64, panel)).toBeUndefined()
  expect(await traces.traceImage!(theirs, halved, 64, { x: 0, y: 0, w: 10, h: 10 })).toBeUndefined()
  expect(await traces.traceImage!(mine, unknown, 64, { x: 0, y: 0, w: 10, h: 10 })).toBeUndefined()
  const whole = await traces.traceImage!(mine, halved, 64, { x: 0, y: 0, w: 200, h: 100 })
  expect(whole).toMatchObject({ width: 64, height: 32 })
}, 60_000)

it("shows an agent the photos of its own deck side by side, upright, and none it cannot read", async () => {
  const hosts = host()
  const shown = await hosts.look!(mine, [halved, rotated, unknown])
  if (shown === undefined) throw Error("expected a picture")
  const { data, info } = await sharp(Buffer.from(shown, "base64")).raw().toBuffer({ resolveWithObject: true })
  expect([info.width, info.height]).toEqual([24 + 3 * 624, 24 + 36 + 624])
  const light = (x: number, y: number) => data[(y * info.width + x) * info.channels]!
  expect(light(24 + 150, 360)).toBeLessThan(15)
  expect(light(24 + 450, 360)).toBeGreaterThan(240)
  expect(light(648 + 300, 210)).toBeGreaterThan(240)
  expect(light(648 + 300, 510)).toBeLessThan(15)
  expect(await hosts.look!(theirs, [sha256])).toBeUndefined()
  expect(await hosts.look!(mine, [unknown])).toBeUndefined()
}, 60_000)
